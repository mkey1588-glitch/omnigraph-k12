import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db, runDbTransaction } from "@/db";
import { ensureSeeded } from "@/db/seed";
import {
  classMemberships,
  classrooms,
  customSchoolEdges,
  diagnosticSessions,
  studentTopicStates,
  users,
  wrongQuestions,
} from "@/db/schema";
import type {
  DiagnosticSessionState,
  DifficultyTier,
  EdgeRelationType,
  GeneratedQuestionInstance,
  LocaleCode,
  MasteryStatus,
  RegionCode,
  SubjectId,
} from "@/types/taxonomy";
import { c, localizeText, sanitizeSvgDiagram, uiPick } from "@/lib/i18n";
import {
  ALL_CANONICAL_TOPICS,
  ALL_REGIONAL_ALIGNMENTS,
} from "@/data/canonical-graph";
import {
  applyDiagnosticAnswer,
  createDiagnosticSession,
  getAncestors,
  getNextDiagnosticQuestion,
  getTopicById,
  summarizeDiagnosis,
  topologicalSort,
  updateBktMastery,
  type CustomEdgeRef,
} from "@/lib/engines/dag-engine";
import { generateQuestion } from "@/lib/engines/item-generator";
import {
  computeRetrievability,
  createInitialWrongCard,
  getElapsedDays,
} from "@/lib/engines/fsrs-engine";
import { masteryToTheta } from "@/lib/engines/irt-engine";
import { recordStudentAttemptAndCalibrateIrt } from "@/lib/record-irt-attempt";
import {
  authorizeStudentAccess,
  extractCreatorUserId,
  isDemoUserId,
  parseSessionFromRequest,
  toPublicQuestionInstance,
} from "@/lib/auth/session";
import {
  loadIrtStatsByTopic,
  syncStudentProgressSideEffects,
} from "@/lib/progress-sync";

type PendingPromptWithVariant = NonNullable<
  DiagnosticSessionState["pendingPrompt"]
> & {
  variantIndex?: number;
};

function getSessionStepCount(session: DiagnosticSessionState): number {
  const rec = session as unknown as {
    history?: unknown[];
    steps?: unknown[];
    questionsAsked?: number;
  };
  if (Array.isArray(rec.history)) return rec.history.length;
  if (Array.isArray(rec.steps)) return rec.steps.length;
  if (typeof rec.questionsAsked === "number") return rec.questionsAsked;
  return 0;
}

function sanitizeSessionForClient(
  session: DiagnosticSessionState
): DiagnosticSessionState {
  const rec = session as unknown as Record<string, unknown>;
  const sanitizeEntryList = (items: unknown[]) =>
    items.map((entry) => {
      if (
        entry &&
        typeof entry === "object" &&
        "instance" in entry &&
        (entry as { instance?: unknown }).instance
      ) {
        const inst = (entry as { instance: GeneratedQuestionInstance }).instance;
        return {
          ...entry,
          instance: {
            ...inst,
            seed: "",
          },
        };
      }
      return entry;
    });

  const copy: Record<string, unknown> = {
    ...rec,
    seed: "",
    pendingPrompt: undefined,
  };
  if (Array.isArray(rec.history)) {
    copy.history = sanitizeEntryList(rec.history);
  }
  if (Array.isArray(rec.steps)) {
    copy.steps = sanitizeEntryList(rec.steps);
  }
  return copy as unknown as DiagnosticSessionState;
}

async function loadScopedCustomEdgesForStudent(
  studentId: string
): Promise<CustomEdgeRef[]> {
  const isDemoStudent = isDemoUserId(studentId);
  const allowedTeachers = new Set<string>(isDemoStudent ? ["tch_wang"] : []);
  if (!isDemoStudent) {
    const memberships = await db
      .select()
      .from(classMemberships)
      .where(eq(classMemberships.studentId, studentId));
    if (memberships.length > 0) {
      const clsRows = await db
        .select()
        .from(classrooms)
        .where(
          inArray(
            classrooms.id,
            memberships.map((m) => m.classId)
          )
        );
      for (const cl of clsRows) {
        allowedTeachers.add(cl.teacherId);
      }
    }
  }
  const schoolEdgeRows = await db.select().from(customSchoolEdges);
  return schoolEdgeRows
    .filter(
      (e) =>
        (isDemoStudent && e.id === "cse_chem_molar_rational") ||
        allowedTeachers.has(extractCreatorUserId(e.createdBy))
    )
    .map((e) => ({
      topicId: e.topicId,
      prerequisiteId: e.prerequisiteId,
      relationType: (e.relationType as EdgeRelationType) || "hard",
      reasonZh: e.reasonZh,
      reasonEn: e.reasonEn,
    }));
}

export async function POST(req: Request) {
  try {
    await ensureSeeded(false);
    const body = await req.json();
    const action = String(body.action ?? "");

    // 1. Generate a standalone parameterized question preview (used by /parent/print worksheet generator)
    if (action === "preview_question") {
      const actor = parseSessionFromRequest(req);
      const actorRole = actor?.role as string | undefined;
      if (
        !actor ||
        (actorRole !== "parent" && actorRole !== "teacher" && actorRole !== "admin")
      ) {
        return NextResponse.json(
          {
            ok: false,
            error: "Parent or teacher session required for worksheet preview.",
          },
          { status: 403 }
        );
      }

      const rawSeed = typeof body.seed === "string" ? body.seed.trim() : "";
      if (
        !rawSeed ||
        rawSeed.startsWith("diag_") ||
        rawSeed.startsWith("twin_")
      ) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: invalid or reserved live assessment seed.",
          },
          { status: 403 }
        );
      }

      const namespacedSeed = `worksheet_preview_${rawSeed.replace(/#\d+$/, "")}`;
      const rawVarIdx = Number(body.variantIndex ?? 0);
      const instance = generateQuestion({
        topicId: String(body.topicId ?? ""),
        difficulty: (body.difficulty as DifficultyTier) ?? "standard",
        regionCode: (body.regionCode as RegionCode) ?? "CN",
        seed: namespacedSeed,
        variantIndex: Number.isFinite(rawVarIdx) ? Math.floor(rawVarIdx) : 0,
      });
      return NextResponse.json({
        ok: true,
        instance: {
          ...instance,
          seed: "",
          svgDiagram: instance.svgDiagram
            ? sanitizeSvgDiagram(instance.svgDiagram)
            : undefined,
        },
      });
    }

    // 2. Start a new Adaptive Prerequisite Diagnostic Session
    if (action === "start") {
      const studentId = String(body.studentId || "stu_leo");
      const access = await authorizeStudentAccess(req, studentId);
      if (!access.allowed) {
        return NextResponse.json(
          { ok: false, error: access.reason ?? "Forbidden" },
          { status: access.status ?? 403 }
        );
      }

      const subjectId = ((body.subjectId as SubjectId) || "math") as SubjectId;
      const regionCode = ((body.regionCode as RegionCode) || "CN") as RegionCode;
      const locale: LocaleCode = (body.locale as LocaleCode) || "zh-CN";
      const mode =
        (body.mode as "target" | "chapter" | "grade_screen") || "target";
      const hasExplicitTargets =
        (Array.isArray(body.targetTopicIds) && body.targetTopicIds.length > 0) ||
        (typeof body.targetTopicId === "string" &&
          body.targetTopicId.trim().length > 0);
      const targetTopicIds =
        Array.isArray(body.targetTopicIds) && body.targetTopicIds.length > 0
          ? (body.targetTopicIds as string[])
          : typeof body.targetTopicId === "string" &&
              body.targetTopicId.trim().length > 0
            ? [body.targetTopicId.trim()]
            : ["mt_math_quad_complete_sq"];
      const confirmRequired = Math.max(
        1,
        Math.min(5, Math.floor(Number(body.confirmRequired ?? 2) || 2))
      );
      const maxQuestions = Math.max(
        3,
        Math.min(30, Math.floor(Number(body.maxQuestions ?? 12) || 12))
      );
      const coldStart = Boolean(body.coldStart);

      const [extraEdges, studentStates, irtStatsByTopic, userRows] =
        await Promise.all([
          loadScopedCustomEdgesForStudent(studentId),
          db
            .select()
            .from(studentTopicStates)
            .where(eq(studentTopicStates.studentId, studentId)),
          loadIrtStatsByTopic(),
          db.select().from(users).where(eq(users.id, studentId)),
        ]);

      const now = new Date();
      const nowIso = now.toISOString();

      const studentTheta =
        studentStates.length > 0
          ? masteryToTheta(
              studentStates.reduce((acc, s) => acc + s.pMastery, 0) /
                studentStates.length
            )
          : 0;

      // Warm-Start CAT: pre-verify empirically mastered (attemptsCount >= 1, R >= 0.85) upstream prerequisites
      // while NEVER skipping unverified `inferred_mastered` (attemptsCount === 0) explicit target nodes!
      const initialKnownMastery: Record<string, MasteryStatus> = {};
      let warmStartSkippedCount = 0;

      if (!coldStart && studentStates.length > 0) {
        const ancestors = getAncestors(targetTopicIds, true, extraEdges);
        const scopeIds = topologicalSort(
          [...new Set([...targetTopicIds, ...ancestors])],
          regionCode,
          extraEdges
        );
        const explicitTargetSet = new Set(targetTopicIds);
        const stateByTopic = new Map(studentStates.map((s) => [s.topicId, s]));

        for (const tid of scopeIds) {
          const isExplicitTarget = explicitTargetSet.has(tid);
          // Single-target diagnostic always verifies the explicitly requested target node
          if (targetTopicIds.length === 1 && isExplicitTarget) {
            continue;
          }
          const st = stateByTopic.get(tid);
          if (!st) continue;
          // Explicit multi-targets require empirical mastery (`status === "mastered"` & `attemptsCount >= 2`);
          // upstream prerequisites require `status === "mastered"` & `attemptsCount >= 1` (never skip 0-attempt inferred nodes).
          if (isExplicitTarget) {
            if (st.status !== "mastered" || st.attemptsCount < 2) continue;
          } else {
            if (st.status !== "mastered" || st.attemptsCount < 1) continue;
          }
          const elapsedDays = st.lastPracticedAt
            ? getElapsedDays(st.lastPracticedAt, now)
            : 0;
          const retrievability = computeRetrievability(
            Math.max(st.fsrsStability, 3),
            elapsedDays
          );
          if (retrievability >= 0.85) {
            initialKnownMastery[tid] = "inferred_mastered";
            warmStartSkippedCount += 1;
          }
        }

        if (targetTopicIds.length > 1) {
          const orderedTargets = topologicalSort(
            targetTopicIds,
            regionCode,
            extraEdges
          );
          const allTargetsSkipped = orderedTargets.every(
            (tid) => initialKnownMastery[tid] === "inferred_mastered"
          );
          if (allTargetsSkipped && orderedTargets.length > 0) {
            const topTarget = orderedTargets[orderedTargets.length - 1];
            delete initialKnownMastery[topTarget];
            warmStartSkippedCount = Math.max(0, warmStartSkippedCount - 1);
          }
        }
      }

      const studentGrade = userRows[0]?.currentGrade ?? undefined;
      const explicitTargetGrades =
        hasExplicitTargets && mode !== "grade_screen"
          ? targetTopicIds
              .map(
                (tid) =>
                  ALL_REGIONAL_ALIGNMENTS.find(
                    (a) => a.topicId === tid && a.regionCode === regionCode
                  )?.localGrade ??
                  getTopicById(tid)?.baselineGrade ??
                  0
              )
              .filter((g) => g > 0)
          : [];
      const maxAllowedGrade =
        studentGrade !== undefined
          ? Math.min(12, Math.max(studentGrade, ...explicitTargetGrades))
          : undefined;

      const session = createDiagnosticSession({
        studentId,
        subjectId,
        regionCode,
        mode,
        targetTopicIds,
        confirmRequired,
        maxQuestions,
        extraEdges,
        initialKnownMastery,
        studentTheta,
        warmStartSkippedCount,
        maxAllowedGrade,
      });

      const rawNextPrompt = getNextDiagnosticQuestion(session, { irtStatsByTopic });
      if (rawNextPrompt) {
        const baseSeed = `diag_${crypto.randomUUID()}`;
        const variantIndex = getSessionStepCount(session);
        const serverInstance = generateQuestion({
          templateId: rawNextPrompt.instance.templateId,
          topicId: rawNextPrompt.topicId,
          difficulty: rawNextPrompt.instance.difficulty,
          regionCode: session.regionCode,
          seed: baseSeed,
          variantIndex,
        });
        rawNextPrompt.instance = {
          ...serverInstance,
          svgDiagram: serverInstance.svgDiagram
            ? sanitizeSvgDiagram(serverInstance.svgDiagram)
            : undefined,
        };
        const pendingSpec: PendingPromptWithVariant = {
          topicId: rawNextPrompt.topicId,
          templateId: serverInstance.templateId,
          seed: baseSeed,
          variantIndex,
          difficulty: serverInstance.difficulty,
          regionCode: session.regionCode,
        };
        session.pendingPrompt = pendingSpec;
      }

      await db.insert(diagnosticSessions).values({
        id: session.sessionId,
        studentId,
        subjectId,
        regionCode,
        label:
          body.label ||
          uiPick(
            locale,
            c(
              `靶向诊断 (${targetTopicIds.length} 节点 · ${regionCode})`,
              `Targeted Diagnostic (${targetTopicIds.length} nodes · ${regionCode})`,
              `ターゲット診断 (${targetTopicIds.length} 単元 · ${regionCode})`,
              `타깃 진단 (${targetTopicIds.length} 노드 · ${regionCode})`,
              `Diagnostik Sasaran (${targetTopicIds.length} topik · ${regionCode})`
            )
          ),
        stateJson: session,
        weakRootsJson: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const publicNextPrompt = rawNextPrompt
        ? {
            ...rawNextPrompt,
            instance: toPublicQuestionInstance(rawNextPrompt.instance),
          }
        : null;

      return NextResponse.json({
        ok: true,
        session: sanitizeSessionForClient(session),
        nextPrompt: publicNextPrompt,
      });
    }

    // 3. Submit an answer in an active Adaptive Diagnostic Session (Server-Authoritative & Atomic Transaction!)
    if (action === "answer" || action === "submit") {
      const sessionId = String(body.sessionId ?? "").trim();
      const locale: LocaleCode = (body.locale as LocaleCode) || "zh-CN";
      const userAnswer = String(body.userAnswer ?? "");
      const whyAskedZh = String(body.whyAskedZh ?? "");
      const whyAskedEn = String(body.whyAskedEn ?? "");

      if (!sessionId) {
        return NextResponse.json(
          { ok: false, error: "Diagnostic sessionId is required." },
          { status: 400 }
        );
      }

      const txOutcome = await runDbTransaction(async (tx) => {
        // STRICT DB-ONLY SESSION LOOKUP INSIDE ATOMIC TX: prevents concurrent replay & client-forged state!
        const existingRows = await tx
          .select()
          .from(diagnosticSessions)
          .where(eq(diagnosticSessions.id, sessionId));

        if (!existingRows[0]) {
          return {
            status: 404,
            payload: { ok: false, error: "Diagnostic session not found." },
          };
        }

        const session: DiagnosticSessionState = existingRows[0].stateJson;
        session.confirmRequired = Math.max(
          1,
          Math.floor(session.confirmRequired || 2)
        );

        const access = await authorizeStudentAccess(req, session.studentId);
        if (!access.allowed) {
          return {
            status: access.status ?? 403,
            payload: { ok: false, error: access.reason ?? "Forbidden" },
          };
        }

        const isCompleted = Boolean(
          session.finished ||
            (session as { completed?: boolean }).completed
        );
        if (isCompleted || !session.pendingPrompt) {
          return {
            status: 409,
            payload: {
              ok: false,
              error: "No active pending question on this diagnostic session.",
            },
          };
        }

        if (
          body.stepIndex !== undefined &&
          body.stepIndex !== null &&
          Number(body.stepIndex) !== getSessionStepCount(session)
        ) {
          return {
            status: 409,
            payload: {
              ok: false,
              error: "Stale diagnostic step submission (stepIndex mismatch).",
            },
          };
        }

        // Re-generate the authoritative question instance on the server from `session.pendingPrompt`
        // CRITICAL DOUBLE-SEED FIX: strip any legacy `#\d+` suffix and pass `variantIndex` explicitly!
        const pending = session.pendingPrompt as PendingPromptWithVariant;
        const cleanSeed = pending.seed.replace(/#\d+$/, "");
        const rawAuthoritative = generateQuestion({
          templateId: pending.templateId,
          topicId: pending.topicId,
          difficulty: pending.difficulty,
          regionCode: pending.regionCode ?? session.regionCode,
          seed: cleanSeed,
          variantIndex: pending.variantIndex ?? 0,
        });
        const authoritativeInstance: GeneratedQuestionInstance = {
          ...rawAuthoritative,
          svgDiagram: rawAuthoritative.svgDiagram
            ? sanitizeSvgDiagram(rawAuthoritative.svgDiagram)
            : undefined,
        };

        const submittedInstId =
          typeof (body.instance as { instanceId?: unknown } | undefined)
            ?.instanceId === "string"
            ? (body.instance as { instanceId: string }).instanceId.trim()
            : "";
        if (
          submittedInstId &&
          submittedInstId !== authoritativeInstance.instanceId
        ) {
          return {
            status: 409,
            payload: {
              ok: false,
              error: "Stale question instance submission.",
            },
          };
        }

        const outcome = applyDiagnosticAnswer(
          session,
          authoritativeInstance,
          userAnswer,
          whyAskedZh,
          whyAskedEn
        );

        const now = new Date();
        const nowIso = now.toISOString();

        // Snapshot pre-attempt mastery across all topics for deduplicated pact sync & unbiased IRT calibration
        const allPrevStates = await tx
          .select()
          .from(studentTopicStates)
          .where(eq(studentTopicStates.studentId, session.studentId));
        const alreadyMasteredBefore = new Set(
          allPrevStates
            .filter(
              (s) => s.status === "mastered" || s.status === "inferred_mastered"
            )
            .map((s) => s.topicId)
        );

        const prevState = allPrevStates.find(
          (s) => s.topicId === authoritativeInstance.topicId
        );
        const pMasteryBefore = prevState?.pMastery ?? 0.35;
        const nextPMastery = updateBktMastery(
          pMasteryBefore,
          outcome.isCorrect,
          authoritativeInstance.difficulty
        );
        const resolvedStatus =
          outcome.updatedTopicStatus !== "untested"
            ? outcome.updatedTopicStatus
            : prevState?.status ?? "untested";

        if (prevState) {
          await tx
            .update(studentTopicStates)
            .set({
              status: resolvedStatus,
              pMastery:
                resolvedStatus === "mastered"
                  ? Math.max(0.88, nextPMastery)
                  : resolvedStatus === "weak"
                    ? Math.min(0.32, nextPMastery)
                    : nextPMastery,
              isRootCause:
                resolvedStatus === "mastered" ||
                resolvedStatus === "inferred_mastered"
                  ? false
                  : prevState.isRootCause,
              attemptsCount: prevState.attemptsCount + 1,
              correctCount:
                prevState.correctCount + (outcome.isCorrect ? 1 : 0),
              lastMisconception: outcome.isCorrect
                ? prevState.lastMisconception
                : outcome.detectedMisconception ?? prevState.lastMisconception,
              lastPracticedAt: nowIso,
            })
            .where(
              and(
                eq(studentTopicStates.studentId, session.studentId),
                eq(studentTopicStates.topicId, authoritativeInstance.topicId)
              )
            );
        } else {
          await tx.insert(studentTopicStates).values({
            studentId: session.studentId,
            topicId: authoritativeInstance.topicId,
            status: resolvedStatus,
            pMastery: nextPMastery,
            attemptsCount: 1,
            correctCount: outcome.isCorrect ? 1 : 0,
            isRootCause: false,
            lastMisconception: outcome.detectedMisconception ?? null,
            fsrsDifficulty: outcome.isCorrect ? 4.5 : 6.8,
            fsrsStability: outcome.isCorrect ? 6.0 : 0.5,
            lastPracticedAt: nowIso,
            nextReviewAt: nowIso,
          });
        }

        // Spin Online Elo-IRT 2PL Data Flywheel using PRE-ATTEMPT `pMasteryBefore`
        await recordStudentAttemptAndCalibrateIrt({
          studentId: session.studentId,
          regionCode: session.regionCode,
          topicId: authoritativeInstance.topicId,
          templateId: authoritativeInstance.templateId,
          difficulty: authoritativeInstance.difficulty,
          isCorrect: outcome.isCorrect,
          pMasteryBefore,
          pMasteryAfter: nextPMastery,
        });

        const newlyMasteredTopicIds: string[] = [];
        if (
          resolvedStatus === "mastered" &&
          !alreadyMasteredBefore.has(authoritativeInstance.topicId)
        ) {
          newlyMasteredTopicIds.push(authoritativeInstance.topicId);
        }

        // Persist Ancestor Mastery Closure Pruning (`inferred_mastered`)
        for (const ancId of outcome.prunedAncestors) {
          const ancPrev = allPrevStates.find((s) => s.topicId === ancId);
          if (!ancPrev) {
            await tx.insert(studentTopicStates).values({
              studentId: session.studentId,
              topicId: ancId,
              status: "inferred_mastered",
              pMastery: 0.85,
              attemptsCount: 0,
              correctCount: 0,
              isRootCause: false,
              fsrsStability: 6.0,
              lastPracticedAt: nowIso,
              nextReviewAt: nowIso,
            });
            newlyMasteredTopicIds.push(ancId);
          } else if (ancPrev.status === "untested") {
            await tx
              .update(studentTopicStates)
              .set({
                status: "inferred_mastered",
                pMastery: 0.85,
                isRootCause: false,
                fsrsStability: Math.max(ancPrev.fsrsStability, 6.0),
                lastPracticedAt: nowIso,
              })
              .where(
                and(
                  eq(studentTopicStates.studentId, session.studentId),
                  eq(studentTopicStates.topicId, ancId)
                )
              );
            newlyMasteredTopicIds.push(ancId);
          }
        }

        // Smoothly update global latent ability theta (EMA rather than overwriting with single-topic mastery)
        const prevTheta = Number.isFinite(session.studentTheta)
          ? (session.studentTheta as number)
          : 0;
        session.studentTheta =
          Math.round(
            (0.7 * prevTheta + 0.3 * masteryToTheta(nextPMastery)) * 1000
          ) / 1000;

        // Auto-capture wrong answers into the FSRS Wrong-Question Book using clean server snapshot
        if (!outcome.isCorrect) {
          const topic = getTopicById(authoritativeInstance.topicId);
          const detectedTag = outcome.detectedMisconception;
          let matchedMisc = detectedTag
            ? topic?.microLesson.misconceptions.find(
                (m) => m.tag === detectedTag
              )
            : undefined;
          if (!matchedMisc && detectedTag) {
            for (const candTopic of ALL_CANONICAL_TOPICS) {
              const found = candTopic.microLesson.misconceptions.find(
                (m) => m.tag === detectedTag
              );
              if (found) {
                matchedMisc = found;
                break;
              }
            }
          }
          const fallbackMisc =
            matchedMisc ?? topic?.microLesson.misconceptions[0];
          const card = createInitialWrongCard(now);
          const wqId = `wq_${session.studentId}_${authoritativeInstance.topicId}`;

          const existingWq = await tx
            .select()
            .from(wrongQuestions)
            .where(eq(wrongQuestions.id, wqId));

          if (existingWq[0]) {
            await tx
              .update(wrongQuestions)
              .set({
                questionSnapshotJson: authoritativeInstance,
                wrongUserAnswer: userAnswer.slice(0, 200),
                misconceptionTag:
                  outcome.detectedMisconception ??
                  existingWq[0].misconceptionTag ??
                  fallbackMisc?.tag ??
                  null,
                misconceptionLabel: matchedMisc
                  ? localizeText(matchedMisc.label, locale, false)
                  : existingWq[0].misconceptionLabel,
                status: "active",
                lapses: existingWq[0].lapses + 1,
                twinClearStreak: 0,
                lastReviewedAt: nowIso,
                nextReviewAt: card.nextReviewAt,
              })
              .where(eq(wrongQuestions.id, wqId));
          } else {
            await tx.insert(wrongQuestions).values({
              id: wqId,
              studentId: session.studentId,
              topicId: authoritativeInstance.topicId,
              templateId: authoritativeInstance.templateId,
              questionSnapshotJson: authoritativeInstance,
              wrongUserAnswer: userAnswer.slice(0, 200),
              misconceptionTag:
                outcome.detectedMisconception ?? fallbackMisc?.tag ?? null,
              misconceptionLabel: fallbackMisc
                ? localizeText(fallbackMisc.label, locale, false)
                : uiPick(
                    locale,
                    c(
                      "概念细节待强化",
                      "Conceptual detail needs reinforcement",
                      "概念の細部を強化",
                      "개념 세부 사항 보강 필요",
                      "Perincian konsep perlu diperkukuh"
                    )
                  ),
              status: "active",
              fsrsDifficulty: card.difficulty,
              fsrsStability: card.stability,
              reps: 0,
              lapses: 1,
              twinClearStreak: 0,
              createdAt: nowIso,
              lastReviewedAt: nowIso,
              nextReviewAt: card.nextReviewAt,
            });
          }
        }

        const irtStatsByTopic = session.finished
          ? undefined
          : await loadIrtStatsByTopic();
        const syncResult = await syncStudentProgressSideEffects({
          studentId: session.studentId,
          newlyMasteredTopicIds,
          alreadyMasteredBeforeAttempt: alreadyMasteredBefore,
          minutesDelta: 2,
        });

        const rawNextPrompt = session.finished
          ? null
          : getNextDiagnosticQuestion(session, { irtStatsByTopic });
        if (rawNextPrompt) {
          const nextBaseSeed = `diag_${crypto.randomUUID()}`;
          const nextVariantIndex = getSessionStepCount(session);
          const nextServerInstance = generateQuestion({
            templateId: rawNextPrompt.instance.templateId,
            topicId: rawNextPrompt.topicId,
            difficulty: rawNextPrompt.instance.difficulty,
            regionCode: session.regionCode,
            seed: nextBaseSeed,
            variantIndex: nextVariantIndex,
          });
          rawNextPrompt.instance = {
            ...nextServerInstance,
            svgDiagram: nextServerInstance.svgDiagram
              ? sanitizeSvgDiagram(nextServerInstance.svgDiagram)
              : undefined,
          };
          const nextPendingSpec: PendingPromptWithVariant = {
            topicId: rawNextPrompt.topicId,
            templateId: nextServerInstance.templateId,
            seed: nextBaseSeed,
            variantIndex: nextVariantIndex,
            difficulty: nextServerInstance.difficulty,
            regionCode: session.regionCode,
          };
          session.pendingPrompt = nextPendingSpec;
        } else {
          session.pendingPrompt = undefined;
        }

        const summary = session.finished ? summarizeDiagnosis(session) : null;

        if (summary) {
          for (const rootId of summary.weakRootIds) {
            await tx
              .update(studentTopicStates)
              .set({ isRootCause: true })
              .where(
                and(
                  eq(studentTopicStates.studentId, session.studentId),
                  eq(studentTopicStates.topicId, rootId)
                )
              );
          }
        }

        await tx
          .update(diagnosticSessions)
          .set({
            stateJson: session,
            weakRootsJson: summary?.weakRootIds ?? [],
            updatedAt: nowIso,
          })
          .where(eq(diagnosticSessions.id, sessionId));

        const publicNextPrompt = rawNextPrompt
          ? {
              ...rawNextPrompt,
              instance: toPublicQuestionInstance(rawNextPrompt.instance),
            }
          : null;

        return {
          status: 200,
          payload: {
            ok: true,
            session: sanitizeSessionForClient(session),
            gradedInstance: {
              ...authoritativeInstance,
              seed: "",
              answerRevealed: true,
            },
            expectedAnswer: authoritativeInstance.answer,
            outcome,
            grading: outcome,
            nextPrompt: publicNextPrompt,
            summary,
            syncResult,
          },
        };
      });

      return NextResponse.json(txOutcome.payload, { status: txOutcome.status });
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported diagnostic action." },
      { status: 400 }
    );
  } catch (error) {
    console.error("Diagnose API error:", error);
    return NextResponse.json(
      { ok: false, error: "Internal diagnostic service error." },
      { status: 500 }
    );
  }
}
