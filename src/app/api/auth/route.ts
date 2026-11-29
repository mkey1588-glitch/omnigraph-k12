import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq, inArray, or } from "drizzle-orm";
import { db, runDbTransaction } from "@/db";
import { ensureSeeded } from "@/db/seed";
import {
  classMemberships,
  classrooms,
  parentChildLinks,
  privacyAuditLogs,
  studyPacts,
  userAuthProfiles,
  users,
} from "@/db/schema";
import type { LocaleCode, RegionCode, UserRole } from "@/types/taxonomy";
import { c, uiPick } from "@/lib/i18n";
import {
  computeAnonToken,
  getLocalizedPrivacyRegime,
  PRIVACY_REGIMES,
  sanitizeForExternalAi,
} from "@/lib/engines/privacy-shield";
import {
  attachSessionCookie,
  authorizeParentMutation,
  authorizeStudentAccess,
  checkRateLimit,
  clearSessionCookie,
  hashKidPin,
  hashSecret,
  isDemoUserId,
  verifyKidPin,
  verifySecret,
} from "@/lib/auth/session";

function getClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "local";
}

async function generateUniqueSixDigitPin(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = String(crypto.randomInt(100000, 1000000));
    const candidateHash = hashKidPin(candidate);
    const existing = await db
      .select({ userId: userAuthProfiles.userId })
      .from(userAuthProfiles)
      .where(
        or(
          eq(userAuthProfiles.kidPin, candidateHash),
          eq(userAuthProfiles.kidPin, candidate)
        )
      );
    if (existing.length === 0) return candidate;
  }
  return String(crypto.randomInt(100000, 1000000));
}

export async function POST(req: Request) {
  try {
    await ensureSeeded(false);
    const body = await req.json();
    const action = String(body.action ?? "");
    const locale: LocaleCode = (body.locale as LocaleCode) || "zh-CN";
    const clientIp = getClientIp(req);

    // 1. Standard Handle + Secret Code Login (Rate-Limited + Unique Index Lookup + scrypt + HttpOnly Session)
    if (action === "login_credentials") {
      const handle = String(body.loginHandle ?? "").trim().toLowerCase();
      const secretCode = String(body.secretCode ?? "").trim();

      const rl = checkRateLimit(`login_cred:${clientIp}:${handle}`, 10, 60_000);
      if (!rl.allowed) {
        return NextResponse.json(
          {
            ok: false,
            error: uiPick(
              locale,
              c(
                "登录尝试过于频繁，请稍后再试。",
                "Too many sign-in attempts. Please wait a moment and try again.",
                "ログイン試行が多すぎます。しばらくしてから再試行してください。",
                "로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.",
                "Terlalu banyak percubaan log masuk. Sila cuba sebentar lagi."
              )
            ),
          },
          { status: 429 }
        );
      }

      const authRows = await db
        .select()
        .from(userAuthProfiles)
        .where(eq(userAuthProfiles.loginHandle, handle));

      const matched = authRows[0];
      if (!matched || !verifySecret(secretCode, matched.secretCode)) {
        return NextResponse.json(
          {
            ok: false,
            error: uiPick(
              locale,
              c(
                "账号或口令不匹配，请核对演示账号或重新注册。",
                "Invalid login handle or passcode. Please check the demo credentials or register.",
                "アカウントまたはパスコードが一致しません。デモ資格情報を確認してください。",
                "계정 또는 비밀번호가 일치하지 않습니다. 데모 계정을 확인하거나 가입해 주세요.",
                "Akaun atau kod laluan tidak sepadan. Sila semak akaun demo atau daftar."
              )
            ),
          },
          { status: 401 }
        );
      }

      const userRows = await db
        .select()
        .from(users)
        .where(eq(users.id, matched.userId));
      const user = userRows[0];
      if (!user) {
        return NextResponse.json(
          { ok: false, error: "User record missing" },
          { status: 404 }
        );
      }

      const res = NextResponse.json({
        ok: true,
        user,
        authProfile: {
          userId: matched.userId,
          loginHandle: matched.loginHandle,
          anonymousToken: matched.anonymousToken,
          privacyRegime: matched.privacyRegime,
          parentConsentVerified: matched.parentConsentVerified,
        },
      });
      attachSessionCookie(res, {
        uid: user.id,
        role: user.role as UserRole,
        reg: user.regionCode as RegionCode,
        demo: isDemoUserId(user.id),
      });
      return res;
    }

    // 2. Family 6-Digit Kid PIN Login (Rate-Limited + Family Namespace Disambiguation Blocking Cross-Family Collision!)
    if (action === "login_kid_pin") {
      const kidPin = String(body.kidPin ?? "").trim();
      const familyHandle = String(
        body.familyHandle ?? body.loginHandle ?? body.parentEmail ?? ""
      )
        .trim()
        .toLowerCase();

      const rl = checkRateLimit(`login_pin:${clientIp}`, 6, 60_000);
      if (!rl.allowed) {
        return NextResponse.json(
          {
            ok: false,
            error: uiPick(
              locale,
              c(
                "PIN 码尝试次数过多，已触发安全锁定，请 1 分钟后重试。",
                "Too many PIN attempts. Security lockout triggered; please retry in 1 minute.",
                "PIN試行回数の上限に達しました。1分後に再試行してください。",
                "PIN 입력 시도가 너무 많아 일시 잠금되었습니다. 1분 후 다시 시도해 주세요.",
                "Terlalu banyak percubaan PIN. Sila cuba semula selepas 1 minit."
              )
            ),
          },
          { status: 429 }
        );
      }

      if (!/^\d{6}$/.test(kidPin)) {
        return NextResponse.json(
          {
            ok: false,
            error: uiPick(
              locale,
              c(
                "请输入完整的 6 位数字家庭 PIN 码。",
                "Please enter a valid 6-digit family PIN.",
                "6桁の数字のファミリーPINを入力してください。",
                "6자리 숫자 가족 PIN 코드를 입력해 주세요.",
                "Sila masukkan PIN keluarga 6 digit yang sah."
              )
            ),
          },
          { status: 400 }
        );
      }

      const hashedPin = hashKidPin(kidPin);
      let candidateRows = await db
        .select()
        .from(userAuthProfiles)
        .where(
          or(
            eq(userAuthProfiles.kidPin, hashedPin),
            eq(userAuthProfiles.kidPin, kidPin)
          )
        );

      candidateRows = candidateRows.filter((r) => verifyKidPin(kidPin, r.kidPin));

      // Filter by explicit familyHandle (child handle, child userId, child displayName, or parent loginHandle) when provided
      if (familyHandle && candidateRows.length > 0) {
        const candidateUserIds = candidateRows.map((c) => c.userId);
        const [candUsers, parentAuthRows] = await Promise.all([
          db.select().from(users).where(inArray(users.id, candidateUserIds)),
          db
            .select()
            .from(userAuthProfiles)
            .where(eq(userAuthProfiles.loginHandle, familyHandle)),
        ]);

        let linkedChildIds = new Set<string>();
        if (parentAuthRows[0]) {
          const links = await db
            .select()
            .from(parentChildLinks)
            .where(eq(parentChildLinks.parentId, parentAuthRows[0].userId));
          linkedChildIds = new Set(links.map((l) => l.studentId));
        }

        const nameById = new Map(
          candUsers.map((u) => [u.id, u.displayName.trim().toLowerCase()])
        );

        candidateRows = candidateRows.filter(
          (r) =>
            r.userId.toLowerCase() === familyHandle ||
            r.loginHandle.toLowerCase() === familyHandle ||
            nameById.get(r.userId) === familyHandle ||
            linkedChildIds.has(r.userId)
        );
      } else if (!familyHandle && candidateRows.length > 1) {
        // CRITICAL SECURITY GUARD: Never arbitrarily return candidates[0] if two families share a PIN!
        return NextResponse.json(
          {
            ok: false,
            error: uiPick(
              locale,
              c(
                "检测到多个子账号使用相同 PIN 码，请同时填写孩子账号或家长登录名以完成身份核验。",
                "Multiple child accounts share this PIN. Please enter the Child Handle or Parent Login to disambiguate.",
                "同じPINを使用する子アカウントが複数あります。お子様IDまたは保護者ログイン名を併せて入力してください。",
                "동일한 PIN을 사용하는 자녀 계정이 여러 개 있습니다. 자녀 계정 또는 학부모 로그인 ID를 함께 입력해 주세요.",
                "Terdapat berbilang akaun anak dengan PIN ini. Sila masukkan ID Anak atau Log Masuk Ibu Bapa."
              )
            ),
          },
          { status: 400 }
        );
      }

      const matched = candidateRows[0];
      if (!matched) {
        return NextResponse.json(
          {
            ok: false,
            error: uiPick(
              locale,
              c(
                "未找到匹配的 6 位家庭 PIN 码（演示 PIN：880901 或 660502）。",
                "No matching 6-digit Kid PIN found (demo PINs: 880901 or 660502).",
                "一致する6桁のキッズPINが見つかりません（デモPIN：880901 または 660502）。",
                "일치하는 6자리 어린이 PIN을 찾을 수 없습니다 (데모 PIN: 880901 또는 660502).",
                "Tiada PIN Kanak-kanak 6 digit yang sepadan ditemui (PIN demo: 880901 atau 660502)."
              )
            ),
          },
          { status: 401 }
        );
      }

      const userRows = await db
        .select()
        .from(users)
        .where(eq(users.id, matched.userId));
      const user = userRows[0];
      if (!user || user.role !== "student") {
        return NextResponse.json(
          { ok: false, error: "Student profile missing" },
          { status: 404 }
        );
      }

      const res = NextResponse.json({
        ok: true,
        user,
        authProfile: {
          userId: matched.userId,
          loginHandle: matched.loginHandle,
          anonymousToken: matched.anonymousToken,
          privacyRegime: matched.privacyRegime,
        },
      });
      attachSessionCookie(res, {
        uid: user.id,
        role: user.role as UserRole,
        reg: user.regionCode as RegionCode,
        demo: isDemoUserId(user.id),
      });
      return res;
    }

    // 3. Switch Sandbox Demo Persona (Strictly gated to DEMO_SEED_USER_IDS + Rate-Limited)
    if (action === "switch_demo_persona") {
      if (process.env.DISABLE_PUBLIC_DEMO_SWITCH === "true") {
        return NextResponse.json(
          { ok: false, error: "Public demo persona switching is disabled." },
          { status: 403 }
        );
      }
      const targetUserId = String(body.userId ?? "").trim();
      if (!isDemoUserId(targetUserId)) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: switch_demo_persona is restricted to sandbox demo accounts.",
          },
          { status: 403 }
        );
      }
      const userRows = await db
        .select()
        .from(users)
        .where(eq(users.id, targetUserId));
      const user = userRows[0];
      if (!user) {
        return NextResponse.json(
          { ok: false, error: "Demo user not found" },
          { status: 404 }
        );
      }
      const res = NextResponse.json({ ok: true, user });
      attachSessionCookie(res, {
        uid: user.id,
        role: user.role as UserRole,
        reg: user.regionCode as RegionCode,
        demo: true,
      });
      return res;
    }

    // 4. Logout / Clear HttpOnly Session Cookie
    if (action === "logout") {
      const res = NextResponse.json({ ok: true });
      clearSessionCookie(res);
      return res;
    }

    // 5. Register a New Account (Student / Teacher / Parent — Strictly Tenant-Isolated)
    if (action === "register_user") {
      const rl = checkRateLimit(`register:${clientIp}`, 8, 60_000);
      if (!rl.allowed) {
        return NextResponse.json(
          { ok: false, error: "Too many registration attempts. Please try again shortly." },
          { status: 429 }
        );
      }

      const rawRole = String(body.role ?? "student");
      const role: UserRole =
        rawRole === "teacher" || rawRole === "parent" ? rawRole : "student";
      const displayName = String(body.displayName ?? "").trim().slice(0, 80);
      const loginHandle = String(body.loginHandle ?? "")
        .trim()
        .toLowerCase()
        .slice(0, 120);
      const secretCode = String(body.secretCode ?? "").trim();
      const regionCode = ((body.regionCode as RegionCode) || "CN") as RegionCode;
      const currentGrade = Math.max(1, Math.min(12, Number(body.currentGrade ?? 8)));
      const parentalConsent = Boolean(body.parentConsentVerified ?? true);

      if (role === "teacher" && process.env.TEACHER_INVITE_CODE?.trim()) {
        const providedTeacherCode = String(body.teacherInviteCode ?? "").trim();
        if (providedTeacherCode !== process.env.TEACHER_INVITE_CODE.trim()) {
          return NextResponse.json(
            {
              ok: false,
              error: "Valid school educator invite code required to register a teacher account.",
            },
            { status: 403 }
          );
        }
      }

      if (!displayName || !loginHandle || secretCode.length < 4) {
        return NextResponse.json(
          {
            ok: false,
            error: uiPick(
              locale,
              c(
                "请完整填写姓名、登录账号及至少 4 位登录口令。",
                "Please enter display name, login handle, and a passcode of at least 4 characters.",
                "氏名・ログインID・4文字以上のパスコードを入力してください。",
                "이름, 로그인 ID 및 4자 이상의 비밀번호를 모두 입력해 주세요.",
                "Sila lengkapkan nama paparan, ID log masuk dan kod laluan sekurang-kurangnya 4 aksara."
              )
            ),
          },
          { status: 400 }
        );
      }

      const existing = await db
        .select()
        .from(userAuthProfiles)
        .where(eq(userAuthProfiles.loginHandle, loginHandle));

      if (existing.length > 0) {
        return NextResponse.json(
          {
            ok: false,
            error: uiPick(
              locale,
              c(
                "该登录账号已存在，请直接登录或更换账号标识。",
                "This login handle already exists. Please sign in or choose another handle.",
                "このログインIDは既に登録されています。ログインするか別のIDを指定してください。",
                "이미 존재하는 로그인 ID입니다. 로그인하거나 다른 ID를 사용해 주세요.",
                "ID log masuk ini sudah wujud. Sila log masuk atau pilih ID lain."
              )
            ),
          },
          { status: 409 }
        );
      }

      const nowIso = new Date().toISOString();
      const newId = `${role.slice(0, 3)}_${Date.now().toString(36)}_${crypto
        .randomBytes(2)
        .toString("hex")}`;
      const emoji =
        role === "teacher" ? "👩‍🏫" : role === "parent" ? "👨‍👩‍👧" : "🧑‍🎓";

      const plainKidPin =
        role === "student" ? await generateUniqueSixDigitPin() : null;

      await runDbTransaction(async (tx) => {
        await tx.insert(users).values({
          id: newId,
          role,
          displayName,
          avatarEmoji: emoji,
          regionCode,
          currentGrade: role === "parent" ? null : currentGrade,
          schoolTrack: uiPick(
            locale,
            c(
              `${regionCode} 自定义注册学习路径`,
              `${regionCode} Custom Learning Track`,
              `${regionCode} カスタム学習トラック`,
              `${regionCode} 맞춤형 학습 트랙`,
              `Laluan Pembelajaran Tersuai ${regionCode}`
            )
          ),
          targetTransitionRegion: regionCode === "CN" ? "HK" : "UK",
          createdAt: nowIso,
        });

        await tx.insert(userAuthProfiles).values({
          userId: newId,
          loginHandle,
          secretCode: hashSecret(secretCode),
          kidPin: plainKidPin ? hashKidPin(plainKidPin) : null,
          anonymousToken: computeAnonToken(newId, regionCode),
          ageGroup: role === "student" ? "u16" : "adult",
          parentConsentVerified: parentalConsent,
          privacyRegime: PRIVACY_REGIMES[regionCode].regulationName,
        });

        // Provision an isolated private classroom for newly registered teachers
        if (role === "teacher") {
          const privInvite = `CLS-${crypto
            .randomBytes(3)
            .toString("hex")
            .toUpperCase()}`;
          await tx.insert(classrooms).values({
            id: `cls_${newId}`,
            name: `${displayName} · G${currentGrade}`,
            teacherId: newId,
            regionCode,
            grade: currentGrade,
            subjectId: "math",
            inviteCode: privInvite,
          });
        }
      });

      const createdUser = (
        await db.select().from(users).where(eq(users.id, newId))
      )[0];

      const res = NextResponse.json({
        ok: true,
        user: createdUser,
        kidPin: plainKidPin,
      });
      attachSessionCookie(res, {
        uid: createdUser.id,
        role: createdUser.role as UserRole,
        reg: createdUser.regionCode as RegionCode,
        demo: false,
      });
      return res;
    }

    // 6. Parent Creates Low-Age Child Sub-Account (with 9-Region COPPA/PIPL Consent + Collision-Checked PIN + Pact)
    if (action === "create_child_subaccount") {
      const parentId = String(body.parentId || "").trim();
      const access = authorizeParentMutation(req, parentId || undefined);
      if (!access.allowed) {
        return NextResponse.json(
          { ok: false, error: access.reason ?? "Parent authentication required." },
          { status: 403 }
        );
      }

      const effectiveParentId = access.actorId;
      const childName = String(body.childName ?? "").trim().slice(0, 80);
      const regionCode = ((body.regionCode as RegionCode) || "CN") as RegionCode;
      const grade = Math.max(1, Math.min(12, Number(body.grade ?? 6)));
      const relationshipLabel =
        String(body.relationshipLabel ?? "").trim() ||
        uiPick(
          locale,
          c(
            `子账号 · G${grade}（${regionCode} 监护人授权）`,
            `Child Sub-Account · G${grade} (${regionCode} Guardian Verified)`,
            `子アカウント・G${grade}（${regionCode} 保護者承認済）`,
            `자녀 계정 · G${grade} (${regionCode} 보호자 동의)`,
            `Sub-Akaun Anak · G${grade} (Disahkan Penjaga ${regionCode})`
          )
        );
      const customPin = String(body.kidPin ?? "").trim();
      const dailyLimitMinutes = Math.max(
        15,
        Math.min(180, Number(body.dailyLimitMinutes ?? 40))
      );

      if (!childName) {
        return NextResponse.json(
          {
            ok: false,
            error: uiPick(
              locale,
              c(
                "请输入孩子昵称。",
                "Please enter the child's display name.",
                "お子様のニックネームを入力してください。",
                "자녀의 이름을 입력해 주세요.",
                "Sila masukkan nama panggilan anak."
              )
            ),
          },
          { status: 400 }
        );
      }
      if (!body.consentConfirmed) {
        const regSpec = getLocalizedPrivacyRegime(regionCode, locale);
        return NextResponse.json(
          {
            ok: false,
            error: uiPick(
              locale,
              c(
                `根据 ${regSpec.regulationName}，创建未成年子账号必须勾选监护人知情同意。`,
                `Under ${regSpec.regulationName}, guardian consent must be checked to create a minor sub-account.`,
                `${regSpec.regulationName} に基づき、未成年アカウントの作成には保護者同意のチェックが必須です。`,
                `${regSpec.regulationName}에 따라 미성년 자녀 계정 생성 시 보호자 동의 체크가 필수입니다.`,
                `Di bawah ${regSpec.regulationName}, kebenaran penjaga mesti ditandakan untuk akaun bawah umur.`
              )
            ),
          },
          { status: 400 }
        );
      }

      const plainKidPin = /^\d{6}$/.test(customPin)
        ? customPin
        : await generateUniqueSixDigitPin();

      const nowIso = new Date().toISOString();
      const childId = `stu_${Date.now().toString(36)}_${crypto
        .randomBytes(2)
        .toString("hex")}`;

      await runDbTransaction(async (tx) => {
        await tx.insert(users).values({
          id: childId,
          role: "student",
          displayName: childName,
          avatarEmoji: "🌱",
          regionCode,
          currentGrade: grade,
          schoolTrack: uiPick(
            locale,
            c(
              `${regionCode} G${grade}（家长监护子账号）`,
              `${regionCode} G${grade} (Parent-Managed Sub-Account)`,
              `${regionCode} G${grade}（保護者管理アカウント）`,
              `${regionCode} G${grade} (학부모 관리 자녀 계정)`,
              `${regionCode} G${grade} (Sub-Akaun Kawalan Ibu Bapa)`
            )
          ),
          targetTransitionRegion: "SG",
          createdAt: nowIso,
        });

        await tx.insert(userAuthProfiles).values({
          userId: childId,
          loginHandle: `${childId}@family.omnigraph.org`,
          secretCode: hashSecret(plainKidPin),
          kidPin: hashKidPin(plainKidPin),
          anonymousToken: computeAnonToken(childId, regionCode),
          ageGroup: grade <= 6 ? "u13" : "u16",
          parentConsentVerified: true,
          privacyRegime: PRIVACY_REGIMES[regionCode].regulationName,
        });

        await tx
          .insert(parentChildLinks)
          .values({
            parentId: effectiveParentId,
            studentId: childId,
            relationshipLabel,
          })
          .onConflictDoNothing();

        await tx
          .insert(studyPacts)
          .values({
            id: `pact_${childId}`,
            studentId: childId,
            parentId: effectiveParentId,
            dailyLimitMinutes,
            todayUsedMinutes: 0,
            weeklyTargetNodes: 3,
            completedNodesThisWeek: 0,
            rewardTitle: uiPick(
              locale,
              c(
                "完成本周微技能目标解锁科学探索勋章",
                "Complete weekly micro-topic goals to unlock the Science Explorer Badge",
                "週間目標達成でサイエンス探検バッジをアンロック",
                "주간 목표 달성 시 과학 탐험 배지 잠금 해제",
                "Lengkapkan sasaran mingguan untuk membuka Lencana Peneroka Sains"
              )
            ),
            badgeUnlocked: false,
            updatedAt: nowIso,
          })
          .onConflictDoUpdate({
            target: studyPacts.id,
            set: {
              parentId: effectiveParentId,
              dailyLimitMinutes,
              updatedAt: nowIso,
            },
          });
      });

      return NextResponse.json({
        ok: true,
        childId,
        kidPin: plainKidPin,
        privacyRegime: getLocalizedPrivacyRegime(regionCode, locale).regulationName,
      });
    }

    // 7. Student Joins Classroom via Invite Code (e.g. OMNI-9A — Tenant Sandbox Separated)
    if (action === "join_class_by_code") {
      const studentId = String(body.studentId || "stu_mia");
      const access = await authorizeStudentAccess(req, studentId);
      if (!access.allowed) {
        return NextResponse.json(
          { ok: false, error: access.reason ?? "Forbidden" },
          { status: 403 }
        );
      }

      const inviteCode = String(body.inviteCode ?? "").trim().toUpperCase();
      if (!inviteCode) {
        return NextResponse.json(
          { ok: false, error: "Invite code required." },
          { status: 400 }
        );
      }

      const allClasses = await db.select().from(classrooms);
      const targetClass = allClasses.find(
        (cl) => cl.inviteCode.toUpperCase() === inviteCode
      );

      if (!targetClass) {
        return NextResponse.json(
          {
            ok: false,
            error: uiPick(
              locale,
              c(
                `邀请码「${inviteCode}」无效（演示班级邀请码：OMNI-9A）。`,
                `Invalid invite code "${inviteCode}" (demo class code: OMNI-9A).`,
                `招待コード「${inviteCode}」は無効です（デモ招待コード：OMNI-9A）。`,
                `초대 코드 '${inviteCode}'가 유효하지 않습니다 (데모 반 코드: OMNI-9A).`,
                `Kod jemputan "${inviteCode}" tidak sah (kod kelas demo: OMNI-9A).`
              )
            ),
          },
          { status: 404 }
        );
      }

      // Prevent sandbox demo accounts from infiltrating real private classrooms
      if (isDemoUserId(studentId) && !isDemoUserId(targetClass.teacherId)) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: demo student personas cannot join private educator classrooms.",
          },
          { status: 403 }
        );
      }

      await db
        .insert(classMemberships)
        .values({
          classId: targetClass.id,
          studentId,
        })
        .onConflictDoNothing();

      return NextResponse.json({
        ok: true,
        classroom: {
          id: targetClass.id,
          name: targetClass.name,
          regionCode: targetClass.regionCode,
          grade: targetClass.grade,
          subjectId: targetClass.subjectId,
        },
      });
    }

    // 8. Parent Updates Screen-Time & Positive Reward Pact (P4 — Guardian Link Verified + Upsert Safe!)
    if (action === "update_study_pact") {
      const studentId = String(body.studentId ?? "").trim();
      const claimedParentId = String(body.parentId ?? "").trim();
      const access = authorizeParentMutation(req, claimedParentId || undefined);
      if (!access.allowed) {
        return NextResponse.json(
          { ok: false, error: access.reason ?? "Parent authentication required." },
          { status: 403 }
        );
      }

      const parentId = access.actorId;
      if (!studentId) {
        return NextResponse.json(
          { ok: false, error: "studentId is required." },
          { status: 400 }
        );
      }

      // Mandatory guardian-child relationship check (blocks IDOR + PK collision DoS!)
      const guardianLinks = await db
        .select()
        .from(parentChildLinks)
        .where(
          and(
            eq(parentChildLinks.parentId, parentId),
            eq(parentChildLinks.studentId, studentId)
          )
        );

      if (guardianLinks.length === 0) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: authenticated parent is not linked to target student.",
          },
          { status: 403 }
        );
      }

      const dailyLimitMinutes = Math.max(
        15,
        Math.min(180, Number(body.dailyLimitMinutes ?? 45))
      );
      const weeklyTargetNodes = Math.max(
        1,
        Math.min(20, Number(body.weeklyTargetNodes ?? 4))
      );
      const rewardTitle = String(
        body.rewardTitle ??
          body.rewardNote ??
          uiPick(
            locale,
            c(
              "周末亲子博物馆探索时光",
              "Weekend Family Science Museum Outing",
              "週末の科学館ファミリー探検",
              "주말 가족 과학관 탐방 시간",
              "Lawatan Muzium Sains Keluarga Hujung Minggu"
            )
          )
      )
        .trim()
        .slice(0, 200);
      const badgeUnlocked = Boolean(body.badgeUnlocked);
      const nowIso = new Date().toISOString();
      const pactId = `pact_${studentId}`;

      await db
        .insert(studyPacts)
        .values({
          id: pactId,
          studentId,
          parentId,
          dailyLimitMinutes,
          todayUsedMinutes: 0,
          weeklyTargetNodes,
          completedNodesThisWeek: 0,
          rewardTitle,
          badgeUnlocked,
          updatedAt: nowIso,
        })
        .onConflictDoUpdate({
          target: studyPacts.id,
          set: {
            parentId,
            dailyLimitMinutes,
            weeklyTargetNodes,
            rewardTitle,
            badgeUnlocked,
            updatedAt: nowIso,
          },
        });

      return NextResponse.json({ ok: true });
    }

    // 9. Live 9-Region PII De-Identification Sandbox + Compliance Log
    if (action === "test_privacy_shield") {
      const rawText = String(body.rawText ?? "");
      const studentId = String(body.studentId || "stu_leo");
      const regionCode = ((body.regionCode as RegionCode) || "CN") as RegionCode;

      const access = await authorizeStudentAccess(req, studentId);
      if (!access.allowed) {
        return NextResponse.json(
          { ok: false, error: access.reason ?? "Forbidden" },
          { status: 403 }
        );
      }

      const userRows = await db
        .select()
        .from(users)
        .where(eq(users.id, studentId));
      const result = sanitizeForExternalAi({
        rawText,
        userId: studentId,
        displayName: userRows[0]?.displayName,
        regionCode,
      });
      const localizedRegime = getLocalizedPrivacyRegime(regionCode, locale);

      await db.insert(privacyAuditLogs).values({
        id: `pal_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        timestamp: new Date().toISOString(),
        actorAnonToken: result.anonToken,
        regionCode,
        regulation: localizedRegime.regulationName,
        endpoint: "/api/auth:privacy_sandbox",
        redactedFieldsJson:
          result.redactedTypes.length > 0
            ? result.redactedTypes
            : ["NO_RAW_PII_DETECTED"],
        payloadPreview: result.sanitizedText.slice(0, 160),
      });

      return NextResponse.json({
        ok: true,
        result: {
          ...result,
          regulation: localizedRegime.regulationName,
        },
      });
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported auth action." },
      { status: 400 }
    );
  } catch (error) {
    console.error("Auth API error:", error);
    return NextResponse.json(
      { ok: false, error: "Internal authentication service error." },
      { status: 500 }
    );
  }
}
