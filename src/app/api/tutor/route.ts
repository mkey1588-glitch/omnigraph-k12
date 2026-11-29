import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { ensureSeeded } from "@/db/seed";
import {
  diagnosticSessions,
  privacyAuditLogs,
  users,
  wrongQuestions,
} from "@/db/schema";
import type {
  DifficultyTier,
  GeneratedQuestionInstance,
  LocaleCode,
  RegionCode,
} from "@/types/taxonomy";
import {
  generateSocraticTutorReply,
  type SocraticTutorRequest,
} from "@/lib/engines/socratic-tutor";
import { generateQuestion } from "@/lib/engines/item-generator";
import {
  computeAnonToken,
  getLocalizedPrivacyRegime,
  sanitizeForExternalAi,
} from "@/lib/engines/privacy-shield";
import { authorizeStudentAccess } from "@/lib/auth/session";
import { c, uiPick } from "@/lib/i18n";

const VALID_REGION_CODES = new Set<RegionCode>([
  "CN",
  "HK",
  "TW",
  "SG",
  "MY",
  "JP",
  "KR",
  "UK",
  "US",
]);

function normalizeLocale(raw: unknown): LocaleCode {
  const val = typeof raw === "string" ? raw.trim() : "";
  if (
    val === "zh-CN" ||
    val === "zh-TW" ||
    val === "en" ||
    val === "ja" ||
    val === "ko" ||
    val === "ms"
  ) {
    return val;
  }
  const lower = val.toLowerCase();
  if (lower === "zh-tw" || lower === "zh-hk" || lower === "zh-hant") {
    return "zh-TW";
  }
  if (lower.startsWith("zh")) return "zh-CN";
  if (lower.startsWith("en")) return "en";
  if (lower.startsWith("ja")) return "ja";
  if (lower.startsWith("ko")) return "ko";
  if (lower.startsWith("ms")) return "ms";
  return "zh-CN";
}

function chunkReplyForStream(text: string): string[] {
  const tokens = text.match(/(\s+|\S+)/g) ?? [text];
  const chunks: string[] = [];
  let buf = "";
  for (const tk of tokens) {
    buf += tk;
    if (buf.length >= 16) {
      chunks.push(buf);
      buf = "";
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

async function rehydrateServerQuestionForScaffolds(params: {
  studentId: string;
  regionCode: RegionCode;
  topicId?: string;
  sessionId?: string;
  wrongId?: string;
  clientQuestion: GeneratedQuestionInstance;
}): Promise<GeneratedQuestionInstance | null> {
  const { studentId, regionCode, topicId, sessionId, wrongId, clientQuestion } =
    params;

  if (sessionId) {
    const diagRows = await db
      .select()
      .from(diagnosticSessions)
      .where(
        and(
          eq(diagnosticSessions.id, sessionId),
          eq(diagnosticSessions.studentId, studentId)
        )
      );
    const pending = diagRows[0]?.stateJson?.pendingPrompt as
      | {
          topicId: string;
          templateId: string;
          difficulty: DifficultyTier;
          regionCode?: RegionCode;
          seed: string;
          variantIndex?: number;
        }
      | undefined;
    if (pending && pending.seed) {
      return generateQuestion({
        templateId: pending.templateId,
        topicId: pending.topicId,
        difficulty: pending.difficulty,
        regionCode: pending.regionCode ?? regionCode,
        seed: pending.seed.replace(/#\d+$/, ""),
        variantIndex: pending.variantIndex ?? 0,
      });
    }
  }

  if (wrongId) {
    const wqRows = await db
      .select()
      .from(wrongQuestions)
      .where(
        and(
          eq(wrongQuestions.id, wrongId),
          eq(wrongQuestions.studentId, studentId)
        )
      );
    if (wqRows[0]) {
      const rawSnap =
        typeof wqRows[0].questionSnapshotJson === "string"
          ? (JSON.parse(
              wqRows[0].questionSnapshotJson
            ) as GeneratedQuestionInstance)
          : wqRows[0].questionSnapshotJson;
      const activeTwin = rawSnap?._activeTwinPrompt as
        | {
            templateId: string;
            difficulty: DifficultyTier;
            regionCode: RegionCode;
            seed: string;
            variantIndex?: number;
          }
        | undefined;
      if (activeTwin && activeTwin.seed) {
        return generateQuestion({
          templateId: activeTwin.templateId,
          topicId: wqRows[0].topicId,
          difficulty: activeTwin.difficulty,
          regionCode: activeTwin.regionCode ?? regionCode,
          seed: activeTwin.seed.replace(/#\d+$/, ""),
          variantIndex: activeTwin.variantIndex ?? 0,
        });
      }
      if (
        rawSnap?.answer ||
        rawSnap?.scaffolds?.some((s) => Boolean(s.expectedAnswer))
      ) {
        return rawSnap;
      }
    }
  }

  // Fallback automatic lookup across student's active diagnostic session or wrong-book cards when client omitted sessionId/wrongId
  const resolvedTopicId = topicId || clientQuestion.topicId;
  const recentDiag = await db
    .select()
    .from(diagnosticSessions)
    .where(eq(diagnosticSessions.studentId, studentId))
    .orderBy(desc(diagnosticSessions.updatedAt))
    .limit(5);

  for (const row of recentDiag) {
    const pending = row.stateJson?.pendingPrompt as
      | {
          topicId: string;
          templateId: string;
          difficulty: DifficultyTier;
          regionCode?: RegionCode;
          seed: string;
          variantIndex?: number;
        }
      | undefined;
    if (
      !row.stateJson?.finished &&
      pending?.seed &&
      (!resolvedTopicId || pending.topicId === resolvedTopicId)
    ) {
      const candidate = generateQuestion({
        templateId: pending.templateId,
        topicId: pending.topicId,
        difficulty: pending.difficulty,
        regionCode: pending.regionCode ?? regionCode,
        seed: pending.seed.replace(/#\d+$/, ""),
        variantIndex: pending.variantIndex ?? 0,
      });
      if (
        !clientQuestion.promptZh ||
        candidate.promptZh === clientQuestion.promptZh ||
        candidate.promptEn === clientQuestion.promptEn
      ) {
        return candidate;
      }
    }
  }

  if (resolvedTopicId) {
    const wqMatches = await db
      .select()
      .from(wrongQuestions)
      .where(
        and(
          eq(wrongQuestions.studentId, studentId),
          eq(wrongQuestions.topicId, resolvedTopicId)
        )
      )
      .limit(5);
    for (const wq of wqMatches) {
      const rawSnap =
        typeof wq.questionSnapshotJson === "string"
          ? (JSON.parse(wq.questionSnapshotJson) as GeneratedQuestionInstance)
          : wq.questionSnapshotJson;
      const activeTwin = rawSnap?._activeTwinPrompt as
        | {
            templateId: string;
            difficulty: DifficultyTier;
            regionCode: RegionCode;
            seed: string;
            variantIndex?: number;
          }
        | undefined;
      if (activeTwin?.seed) {
        const candidate = generateQuestion({
          templateId: activeTwin.templateId,
          topicId: wq.topicId,
          difficulty: activeTwin.difficulty,
          regionCode: activeTwin.regionCode ?? regionCode,
          seed: activeTwin.seed.replace(/#\d+$/, ""),
          variantIndex: activeTwin.variantIndex ?? 0,
        });
        if (
          !clientQuestion.promptZh ||
          candidate.promptZh === clientQuestion.promptZh ||
          candidate.promptEn === clientQuestion.promptEn
        ) {
          return candidate;
        }
      }
      if (
        (rawSnap?.answer ||
          rawSnap?.scaffolds?.some((s) => Boolean(s.expectedAnswer))) &&
        (!clientQuestion.promptZh ||
          rawSnap.promptZh === clientQuestion.promptZh ||
          rawSnap.promptEn === clientQuestion.promptEn)
      ) {
        return rawSnap;
      }
    }
  }

  return null;
}

export async function POST(req: Request) {
  try {
    await ensureSeeded(false);
    const body = (await req.json()) as SocraticTutorRequest & {
      studentId?: string;
      sessionId?: string;
      diagnosticSessionId?: string;
      wrongId?: string;
      wrongQuestionId?: string;
      stream?: boolean;
    };

    const locale = normalizeLocale(body.locale);
    const rawRegion = String(body.regionCode || "CN")
      .trim()
      .toUpperCase();
    const regionCode: RegionCode = VALID_REGION_CODES.has(rawRegion as RegionCode)
      ? (rawRegion as RegionCode)
      : "CN";
    const studentId = String(body.studentId || "stu_leo").trim();
    const access = await authorizeStudentAccess(req, studentId);
    if (!access.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: uiPick(
            locale,
            c(
              "无权访问该学生的 AI 导师会话。",
              "Forbidden: unauthorized student tutor session.",
              "この生徒のAIチューターセッションにアクセスする権限がありません。",
              "해당 학생의 AI 튜터 세션에 접근할 권한이 없습니다.",
              "Tiada kebenaran untuk mengakses sesi tutor AI pelajar ini."
            )
          ),
        },
        { status: access.status ?? 403 }
      );
    }

    const userRows = await db.select().from(users).where(eq(users.id, studentId));
    const displayName = userRows[0]?.displayName;

    const redactedTypeSet = new Set<string>();
    const anonToken = computeAnonToken(studentId, regionCode);
    const regulation = getLocalizedPrivacyRegime(
      regionCode,
      locale
    ).regulationName;

    const scrub = (raw: string | undefined): string => {
      if (!raw) return "";
      const res = sanitizeForExternalAi({
        rawText: raw,
        userId: studentId,
        displayName,
        regionCode,
        locale,
      });
      for (const t of res.redactedTypes) redactedTypeSet.add(t);
      return res.sanitizedText;
    };

    let lastStudentMessagePreview = "";
    const sanitizedMessages = (body.messages ?? []).map((msg) => {
      const role =
        msg.role === "assistant" ? ("assistant" as const) : ("user" as const);
      const content = scrub(String(msg.content ?? ""));
      if (role === "user" && content.trim()) {
        lastStudentMessagePreview = content.slice(0, 140);
      }
      return { role, content };
    });

    const sanitizedWrongAnswer = body.studentWrongAnswer
      ? scrub(String(body.studentWrongAnswer))
      : undefined;

    let sanitizedQuestion: GeneratedQuestionInstance | undefined = body.question
      ? {
          ...body.question,
          promptZh: scrub(body.question.promptZh),
          promptEn: scrub(body.question.promptEn),
          promptZhTw: body.question.promptZhTw
            ? scrub(body.question.promptZhTw)
            : undefined,
          promptI18n: body.question.promptI18n
            ? (Object.fromEntries(
                Object.entries(body.question.promptI18n).map(([k, v]) => [
                  k,
                  typeof v === "string" ? scrub(v) : v,
                ])
              ) as GeneratedQuestionInstance["promptI18n"])
            : undefined,
        }
      : undefined;

    if (sanitizedQuestion) {
      const serverHydrated = await rehydrateServerQuestionForScaffolds({
        studentId,
        regionCode,
        topicId: body.topicId,
        sessionId:
          String(body.sessionId ?? body.diagnosticSessionId ?? "").trim() ||
          undefined,
        wrongId:
          String(body.wrongId ?? body.wrongQuestionId ?? "").trim() ||
          undefined,
        clientQuestion: sanitizedQuestion,
      });
      if (serverHydrated) {
        sanitizedQuestion = {
          ...sanitizedQuestion,
          answer: serverHydrated.answer,
          acceptedEquivalents: serverHydrated.acceptedEquivalents,
          scaffolds: serverHydrated.scaffolds?.length
            ? serverHydrated.scaffolds
            : sanitizedQuestion.scaffolds,
        };
      }
    }

    const latestPreview =
      lastStudentMessagePreview ||
      sanitizedWrongAnswer?.slice(0, 140) ||
      sanitizedQuestion?.promptZh?.slice(0, 140) ||
      "[Empty prompt]";

    const latestRedacted = Array.from(redactedTypeSet);

    if (anonToken) {
      await db.insert(privacyAuditLogs).values({
        id: `pal_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        timestamp: new Date().toISOString(),
        actorAnonToken: anonToken,
        regionCode,
        regulation,
        endpoint: "/api/tutor",
        redactedFieldsJson:
          latestRedacted.length > 0 ? latestRedacted : ["NO_RAW_PII_DETECTED"],
        payloadPreview: latestPreview,
      });
    }

    const resolvedTopicId =
      (typeof body.topicId === "string" ? body.topicId.trim() : "") ||
      sanitizedQuestion?.topicId ||
      "";

    const tutorRequest: SocraticTutorRequest = {
      userId: studentId,
      displayName,
      regionCode,
      locale,
      bilingual:
        typeof body.bilingual === "boolean" ? body.bilingual : undefined,
      topicId: resolvedTopicId,
      question: sanitizedQuestion,
      studentWrongAnswer: sanitizedWrongAnswer,
      detectedMisconceptionTag:
        typeof body.detectedMisconceptionTag === "string"
          ? body.detectedMisconceptionTag.trim().slice(0, 120)
          : undefined,
      checkStepsMode:
        typeof body.checkStepsMode === "boolean"
          ? body.checkStepsMode
          : undefined,
      messages: sanitizedMessages,
    };

    const response = await generateSocraticTutorReply(tutorRequest);

    const privacyShield = {
      anonToken,
      regulation,
      redactedTypes: latestRedacted,
    };

    if (body.stream) {
      const encoder = new TextEncoder();
      const chunks = chunkReplyForStream(response.reply);
      let cancelled = false;
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const sendEvent = (event: string, data: unknown) => {
            if (cancelled) return;
            try {
              controller.enqueue(
                encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
              );
            } catch {
              cancelled = true;
            }
          };

          sendEvent("meta", {
            provider: response.provider,
            groundedStandardCode: response.groundedStandardCode,
            referencedPrerequisites: response.referencedPrerequisites,
            stepDiagnosis: response.stepDiagnosis ?? null,
            privacyShield,
          });

          for (const part of chunks) {
            if (cancelled) break;
            sendEvent("delta", { text: part });
            await new Promise((r) => setTimeout(r, 12));
          }

          if (!cancelled) {
            sendEvent("done", { ok: true });
            try {
              controller.close();
            } catch {
              // Ignore if already closed
            }
          }
        },
        cancel() {
          cancelled = true;
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    return NextResponse.json({
      ok: true,
      ...response,
      privacyShield,
    });
  } catch (error) {
    console.error("Socratic Tutor API error:", error);
    return NextResponse.json(
      { ok: false, error: "Internal tutor service error." },
      { status: 500 }
    );
  }
}
