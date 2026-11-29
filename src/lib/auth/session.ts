import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import type { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  classMemberships,
  classrooms,
  parentChildLinks,
} from "@/db/schema";
import type {
  GeneratedQuestionInstance,
  RegionCode,
  UserRole,
} from "@/types/taxonomy";

export const SESSION_COOKIE_NAME = "omni_session";

export const DEMO_SEED_USER_IDS = [
  "stu_leo",
  "stu_mia",
  "stu_chloe",
  "stu_mei",
  "stu_kenta",
  "stu_minjun",
  "stu_aryan",
  "tch_wang",
  "par_lin",
] as const;

const DEMO_USER_SET = new Set<string>(DEMO_SEED_USER_IDS);

export function isDemoUserId(userId: string | null | undefined): boolean {
  if (!userId) return false;
  return DEMO_USER_SET.has(userId);
}

function getAuthSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }
  if (
    (process.env.NODE_ENV === "production" &&
      process.env.NEXT_PHASE !== "phase-production-build") ||
    process.env.ENFORCE_PRODUCTION_SECRETS === "true"
  ) {
    throw new Error("FATAL: AUTH_SECRET (>= 32 chars) is required in production.");
  }
  return createHmac("sha256", process.cwd())
    .update("omnigraph:dev-session-secret:v2")
    .digest("hex");
}

function getKidPinPepper(): string {
  const isProdRuntime =
    (process.env.NODE_ENV === "production" &&
      process.env.NEXT_PHASE !== "phase-production-build") ||
    process.env.ENFORCE_PRODUCTION_SECRETS === "true";
  const pepper = process.env.KID_PIN_PEPPER?.trim();
  if (pepper && pepper.length >= 32) {
    return pepper;
  }
  if (pepper && isProdRuntime) {
    throw new Error(
      "FATAL: KID_PIN_PEPPER (>= 32 chars) is required in production."
    );
  }
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }
  if (isProdRuntime) {
    throw new Error(
      "FATAL: KID_PIN_PEPPER or AUTH_SECRET (>= 32 chars) is required in production."
    );
  }
  if (pepper) return pepper;
  if (configured) return configured;
  return createHmac("sha256", process.cwd())
    .update("omnigraph:kid-pin-pepper:v2")
    .digest("hex");
}

const SCRYPT_PREFIX = "scrypt$";
const PIN_SCRYPT_PREFIX = "pin_scrypt$";
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };

export function isHashedSecret(stored: string | null | undefined): boolean {
  return Boolean(stored && stored.startsWith(SCRYPT_PREFIX));
}

export function isHashedKidPin(stored: string | null | undefined): boolean {
  return Boolean(stored && stored.startsWith(PIN_SCRYPT_PREFIX));
}

/**
 * Hash a user password / secretCode using Node native `scrypt` + random 16-byte salt.
 * Output format: `scrypt$<saltHex>$<derivedKeyHex>`
 */
export function hashSecret(plain: string, fixedSaltHex?: string): string {
  const normalized = plain.trim();
  const saltHex = fixedSaltHex ?? randomBytes(16).toString("hex");
  const derived = scryptSync(
    normalized,
    Buffer.from(saltHex, "hex"),
    32,
    SCRYPT_PARAMS
  );
  return `${SCRYPT_PREFIX}${saltHex}$${derived.toString("hex")}`;
}

/**
 * Constant-time verification of a user password / secretCode against a stored `scrypt` hash.
 * Transparently supports legacy plaintext values prior to automatic DB hash migration.
 */
export function verifySecret(plain: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  const normalized = plain.trim();
  if (!stored.startsWith(SCRYPT_PREFIX)) {
    const a = Buffer.from(normalized, "utf8");
    const b = Buffer.from(stored, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  }
  const parts = stored.slice(SCRYPT_PREFIX.length).split("$");
  if (parts.length !== 2) return false;
  const [saltHex, expectedHex] = parts;
  try {
    const candidate = scryptSync(
      normalized,
      Buffer.from(saltHex, "hex"),
      32,
      SCRYPT_PARAMS
    );
    const expected = Buffer.from(expectedHex, "hex");
    return (
      candidate.length === expected.length &&
      timingSafeEqual(candidate, expected)
    );
  } catch {
    return false;
  }
}

/**
 * Deterministic domain-peppered `scrypt` hash for 6-digit Family Kid PINs.
 * Keeps raw PINs out of the database while preserving O(1) indexed lookup on `kid_pin`.
 */
export function hashKidPin(pin: string): string {
  const normalized = pin.trim();
  const pepperSalt = createHmac("sha256", getKidPinPepper())
    .update("omnigraph:kid-pin-domain-salt:v1")
    .digest()
    .subarray(0, 16);
  const derived = scryptSync(normalized, pepperSalt, 24, SCRYPT_PARAMS);
  return `${PIN_SCRYPT_PREFIX}${derived.toString("hex")}`;
}

export function verifyKidPin(
  pin: string,
  stored: string | null | undefined
): boolean {
  if (!stored) return false;
  const normalized = pin.trim();
  if (!stored.startsWith(PIN_SCRYPT_PREFIX)) {
    const a = Buffer.from(normalized, "utf8");
    const b = Buffer.from(stored, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  }
  const candidate = Buffer.from(hashKidPin(normalized), "utf8");
  const expected = Buffer.from(stored, "utf8");
  return (
    candidate.length === expected.length && timingSafeEqual(candidate, expected)
  );
}

export interface SessionPayload {
  uid: string;
  role: UserRole;
  reg: RegionCode;
  demo: boolean;
  exp: number; // Unix timestamp in seconds
}

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(b64url: string): Buffer {
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
  return Buffer.from(b64 + pad, "base64");
}

export function signSessionToken(
  payload: Omit<SessionPayload, "exp">,
  ttlSeconds = 7 * 24 * 3600
): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const bodySegment = toBase64Url(JSON.stringify(fullPayload));
  const sig = createHmac("sha256", getAuthSecret())
    .update(bodySegment)
    .digest();
  return `${bodySegment}.${toBase64Url(sig)}`;
}

export function verifySessionToken(
  token: string | null | undefined
): SessionPayload | null {
  if (!token || typeof token !== "string") return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf(".")) return null;

  const bodySegment = token.slice(0, dotIdx);
  const sigSegment = token.slice(dotIdx + 1);

  try {
    const expectedSig = createHmac("sha256", getAuthSecret())
      .update(bodySegment)
      .digest();
    const providedSig = fromBase64Url(sigSegment);
    if (
      expectedSig.length !== providedSig.length ||
      !timingSafeEqual(expectedSig, providedSig)
    ) {
      return null;
    }

    const parsed = JSON.parse(
      fromBase64Url(bodySegment).toString("utf8")
    ) as Partial<SessionPayload>;

    if (
      !parsed ||
      typeof parsed.uid !== "string" ||
      !parsed.role ||
      !parsed.reg ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    if (parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }

    return {
      uid: parsed.uid,
      role: parsed.role,
      reg: parsed.reg,
      demo: Boolean(parsed.demo),
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function parseSessionFromRequest(req: Request): SessionPayload | null {
  const cookieHeader = req.headers.get("cookie");
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const part of pairs) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === SESSION_COOKIE_NAME) {
      let rawVal: string;
      try {
        rawVal = decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch {
        return null;
      }
      return verifySessionToken(rawVal);
    }
  }
  return null;
}

export function attachSessionCookie(
  res: NextResponse,
  payload: Omit<SessionPayload, "exp">,
  ttlSeconds = 7 * 24 * 3600
): string {
  const token = signSessionToken(payload, ttlSeconds);
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ttlSeconds,
  });
  return token;
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export interface AccessDecision {
  allowed: boolean;
  actorId: string;
  actorRole: UserRole;
  isDemo: boolean;
  status?: number;
  reason?: string;
}

/**
 * RBAC check for reading/writing a student's learning records:
 * - Built-in sandbox demo personas (`stu_leo`, `stu_mia`, etc.) are accessible in sandbox mode
 *   unless a real non-demo student session attempts to cross-write another non-demo student.
 * - Demo personas (`session.demo` or `isDemoUserId(session.uid)`) are strictly blocked from accessing real student data.
 * - Real registered student accounts strictly require an authenticated session belonging to:
 *   (a) the student themselves, (b) a linked parent in `parent_child_links`, or (c) the student's classroom teacher.
 */
export async function authorizeStudentAccess(
  req: Request,
  targetStudentId: string
): Promise<AccessDecision> {
  const session = parseSessionFromRequest(req);

  if (isDemoUserId(targetStudentId)) {
    return {
      allowed: true,
      actorId: session?.uid ?? targetStudentId,
      actorRole: session?.role ?? "student",
      isDemo: true,
    };
  }

  if (!session) {
    return {
      allowed: false,
      actorId: "anonymous",
      actorRole: "student",
      isDemo: false,
      status: 401,
      reason: "Authentication required to access registered student records.",
    };
  }

  if (session.demo || isDemoUserId(session.uid)) {
    if (!isDemoUserId(targetStudentId)) {
      return {
        allowed: false,
        actorId: session.uid,
        actorRole: session.role,
        isDemo: true,
        status: 403,
        reason: "Demo persona cannot access real student data.",
      };
    }
  }

  if (session.uid === targetStudentId) {
    return {
      allowed: true,
      actorId: session.uid,
      actorRole: session.role,
      isDemo: session.demo,
    };
  }

  if (session.role === "parent") {
    const links = await db
      .select()
      .from(parentChildLinks)
      .where(
        and(
          eq(parentChildLinks.parentId, session.uid),
          eq(parentChildLinks.studentId, targetStudentId)
        )
      );
    if (links.length > 0) {
      return {
        allowed: true,
        actorId: session.uid,
        actorRole: "parent",
        isDemo: session.demo,
      };
    }
  }

  if (session.role === "teacher") {
    const teacherClasses = await db
      .select({ id: classrooms.id })
      .from(classrooms)
      .where(eq(classrooms.teacherId, session.uid));
    const classIds = teacherClasses.map((c) => c.id);
    if (classIds.length > 0) {
      const memberRows = await db
        .select()
        .from(classMemberships)
        .where(
          and(
            inArray(classMemberships.classId, classIds),
            eq(classMemberships.studentId, targetStudentId)
          )
        );
      if (memberRows.length > 0) {
        return {
          allowed: true,
          actorId: session.uid,
          actorRole: "teacher",
          isDemo: session.demo,
        };
      }
    }
  }

  return {
    allowed: false,
    actorId: session.uid,
    actorRole: session.role,
    isDemo: session.demo,
    reason: "Forbidden: horizontal access to another student's records is blocked.",
  };
}

export function authorizeParentMutation(
  req: Request,
  claimedParentId?: string
): AccessDecision {
  const session = parseSessionFromRequest(req);
  if (!session) {
    return {
      allowed: false,
      actorId: "",
      actorRole: "student",
      isDemo: false,
      reason: "Authentication required",
    };
  }
  if (session.role !== "parent") {
    return {
      allowed: false,
      actorId: session.uid,
      actorRole: session.role,
      isDemo: session.demo,
      reason: "Forbidden: valid parent session required.",
    };
  }
  if (claimedParentId && claimedParentId !== session.uid) {
    return {
      allowed: false,
      actorId: session.uid,
      actorRole: session.role,
      isDemo: session.demo,
      reason: "Forbidden: authenticated parent session does not match parentId.",
    };
  }
  return {
    allowed: true,
    actorId: session.uid,
    actorRole: "parent",
    isDemo: Boolean(session.demo),
  };
}

export function authorizeEducatorMutation(
  req: Request,
  claimedTeacherId?: string
): AccessDecision {
  const session = parseSessionFromRequest(req);
  if (!session) {
    return {
      allowed: false,
      actorId: "",
      actorRole: "student",
      isDemo: false,
      reason: "Authentication required",
    };
  }
  if (session.role !== "teacher") {
    return {
      allowed: false,
      actorId: session.uid,
      actorRole: session.role,
      isDemo: session.demo,
      reason: "Forbidden: teacher role required for educator studio mutations.",
    };
  }
  if (claimedTeacherId && claimedTeacherId !== session.uid) {
    return {
      allowed: false,
      actorId: session.uid,
      actorRole: session.role,
      isDemo: session.demo,
      reason: "Forbidden: authenticated teacher session does not match teacherId.",
    };
  }
  return {
    allowed: true,
    actorId: session.uid,
    actorRole: "teacher",
    isDemo: Boolean(session.demo),
  };
}

const RATE_LIMIT_GLOBAL_KEY = "__OMNI_RATE_LIMIT_BUCKETS__";

export function checkRateLimit(
  bucketKey: string,
  maxAttempts = 8,
  windowMs = 60_000
): { allowed: boolean; retryAfterSec: number } {
  const g = globalThis as Record<string, unknown>;
  let store = g[RATE_LIMIT_GLOBAL_KEY] as Map<string, number[]> | undefined;
  if (!(store instanceof Map)) {
    store = new Map<string, number[]>();
    g[RATE_LIMIT_GLOBAL_KEY] = store;
  }

  const now = Date.now();
  const safeMax = Number.isFinite(maxAttempts)
    ? Math.max(1, Math.floor(maxAttempts))
    : 8;
  const safeWindow = Number.isFinite(windowMs)
    ? Math.max(1_000, Math.floor(windowMs))
    : 60_000;
  const cutoff = now - safeWindow;

  // Prune stale buckets when map grows or entries expire
  if (store.size > 256) {
    for (const [k, timestamps] of store.entries()) {
      const filtered = timestamps.filter((t) => t > cutoff);
      if (filtered.length === 0) {
        store.delete(k);
      } else if (filtered.length !== timestamps.length) {
        store.set(k, filtered);
      }
    }
  }

  const key = bucketKey || "default";
  const existing = store.get(key) ?? [];
  const active = existing.filter((t) => t > cutoff);

  if (active.length >= safeMax) {
    store.set(key, active);
    const oldest = active[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + safeWindow - now) / 1000)
    );
    return { allowed: false, retryAfterSec };
  }

  active.push(now);
  store.set(key, active);
  return { allowed: true, retryAfterSec: 0 };
}

export function getClientIp(req: Request): string {
  const vercelFwd = req.headers.get("x-vercel-forwarded-for");
  if (vercelFwd) {
    const parts = vercelFwd
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return "local";
}

export function toPublicQuestionInstance(
  inst: GeneratedQuestionInstance
): GeneratedQuestionInstance {
  const sanitizedChoices = inst.choices?.map((choice) => {
    const { misconceptionTag: _strippedTag, ...restChoice } = choice;
    void _strippedTag;
    return restChoice;
  });

  const sanitizedScaffolds = (inst.scaffolds ?? []).map((scaffold) => {
    const raw = {
      ...scaffold,
      expectedAnswer: "",
      expectedAnswerEn: undefined,
      expectedAnswerI18n: undefined,
      expectedAnswerZhTw: undefined,
      acceptedEquivalents: undefined,
    } as Record<string, unknown>;
    return raw as unknown as GeneratedQuestionInstance["scaffolds"][number];
  });

  const publicCopy: Record<string, unknown> = {
    ...inst,
    seed: "",
    answer: "",
    answerEn: undefined,
    answerI18n: undefined,
    answerZhTw: undefined,
    acceptedEquivalents: undefined,
    explanationZh: "",
    explanationEn: "",
    explanationI18n: undefined,
    explanationZhTw: undefined,
    misconceptionsByValue: undefined,
    _activeTwinPrompt: undefined,
    choices: sanitizedChoices,
    scaffolds: sanitizedScaffolds,
    answerRevealed: false,
  };

  return publicCopy as unknown as GeneratedQuestionInstance;
}

export function extractCreatorUserId(createdBy: string): string {
  if (!createdBy) return "";
  if (createdBy.includes("::")) {
    return createdBy.split("::")[0];
  }
  if (
    createdBy === "tch_wang" ||
    createdBy.includes("王知行") ||
    createdBy.includes("Evelyn Wang")
  ) {
    return "tch_wang";
  }
  return createdBy;
}
