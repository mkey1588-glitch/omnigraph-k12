import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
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
  toPublicQuestionInstance,
} from "@/lib/auth/session";
import {
  loadIrtStatsByTopic,
  syncStudentProgressSideEffects,
} from "@/lib/progress-sync";

async function loadScopedCustomEdgesForStudent(
  studentId: string
): Promise<CustomEdgeRef[]> {
  const allowedTeachers = new Set<string>(["tch_wang"]);
  if (!isDemoUserId(studentId)) {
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
        e.id === "cse_chem_molar_rational" ||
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
      const instance = generateQuestion({
        topicId: String(body.topicId ?? ""),
        difficulty: (body.difficulty as DifficultyTier) ?? "standard",
        regionCode: (body.regionCode as RegionCode) ?? "CN",
        seed: String(body.seed ?? `prev_${Date.now()}`),
        variantIndex: Number(body.variantIndex ?? 0),
      });
      return NextResponse.json({
        ok: true,
        instance: {
          ...instance,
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
          { status: 403 }
        );
      }

      const subjectId = ((body.subjectId as SubjectId) || "math") as SubjectId;
      const regionCode = ((body.regionCode as RegionCode) || "CN") as RegionCode;
      const locale: LocaleCode = (body.locale as LocaleCode) || "zh-CN";
      const mode =
        (body.mode as "target" | "chapter" | "grade_screen") || "target";
      const targetTopicIds = Array.isArray(body.targetTopicIds)
        ? (body.targetTopicIds as string[])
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
        maxAllowedGrade: studentGrade ? Math.min(12, studentGrade + 2) : undefined,
      });

      const rawNextPrompt = getNextDiagnosticQuestion(session, { irtStatsByTopic });
      if (rawNextPrompt) {
        session.pendingPrompt = {
          topicId: rawNextPrompt.topicId,
          templateId: rawNextPrompt.instance.templateId,
          seed: rawNextPrompt.instance.seed,
          difficulty: rawNextPrompt.instance.difficulty,
          regionCode: session.regionCode,
        };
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
        session: {
          ...session,
          pendingPrompt: undefined,
        },
        nextPrompt: publicNextPrompt,
      });
    }

    // 3. Submit an answer in an active Adaptive Diagnostic Session (Server-Authoritative Grading!)
    if (action === "answer") {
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

      // STRICT DB-ONLY SESSION LOOKUP: Never fall back to client-forged `body.session`!
      const existingRows = await db
        .select()
        .from(diagnosticSessions)
        .where(eq(diagnosticSessions.id, sessionId));

      if (!existingRows[0]) {
        return NextResponse.json(
          { ok: false, error: "Diagnostic session not found." },
          { status: 404 }
        );
      }

      const session: DiagnosticSessionState = existingRows[0].stateJson;
      session.confirmRequired = Math.max(1, Math.floor(session.confirmRequired || 2));

      const access = await authorizeStudentAccess(req, session.studentId);
      if (!access.allowed) {
        return NextResponse.json(
          { ok: false, error: access.reason ?? "Forbidden" },
          { status: 403 }
        );
      }

      if (session.finished || !session.pendingPrompt) {
        return NextResponse.json(
          { ok: false, error: "No active pending question on this diagnostic session." },
          { status: 409 }
        );
      }

      // Re-generate the authoritative question instance on the server from `session.pendingPrompt`
      // (ignores any client-manipulated `body.instance.answer` or `body.instance.svgDiagram`!)
      const pending = session.pendingPrompt;
      const authoritativeInstance: GeneratedQuestionInstance = generateQuestion({
        topicId: pending.topicId,
        templateId: pending.templateId,
        difficulty: pending.difficulty,
        regionCode: pending.regionCode,
        seed: pending.seed,
      });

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
      const allPrevStates = await db
        .select()
        .from(studentTopicStates)
        .where(eq(studentTopicStates.studentId, session.studentId));
      const alreadyMasteredBefore = new Set(
        allPrevStates
          .filter((s) => s.status === "mastered" || s.status === "inferred_mastered")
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
        await db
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
              resolvedStatus === "mastered" || resolvedStatus === "inferred_mastered"
                ? false
                : prevState.isRootCause,
            attemptsCount: prevState.attemptsCount + 1,
            correctCount: prevState.correctCount + (outcome.isCorrect ? 1 : 0),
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
        await db.insert(studentTopicStates).values({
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
          await db.insert(studentTopicStates).values({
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
          await db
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
        Math.round((0.7 * prevTheta + 0.3 * masteryToTheta(nextPMastery)) * 1000) /
        1000;

      // Auto-capture wrong answers into the FSRS Wrong-Question Book using clean server snapshot
      if (!outcome.isCorrect) {
        const topic = getTopicById(authoritativeInstance.topicId);
        const matchedMisc = topic?.microLesson.misconceptions.find(
          (m) => m.tag === outcome.detectedMisconception
        );
        const fallbackMisc = matchedMisc ?? topic?.microLesson.misconceptions[0];
        const card = createInitialWrongCard(now);
        const wqId = `wq_${session.studentId}_${authoritativeInstance.topicId}`;

        const existingWq = await db
          .select()
          .from(wrongQuestions)
          .where(eq(wrongQuestions.id, wqId));

        if (existingWq[0]) {
          await db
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
          await db.insert(wrongQuestions).values({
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

      const [irtStatsByTopic, syncResult] = await Promise.all([
        session.finished ? Promise.resolve(undefined) : loadIrtStatsByTopic(),
        syncStudentProgressSideEffects({
          studentId: session.studentId,
          newlyMasteredTopicIds,
          alreadyMasteredBeforeAttempt: alreadyMasteredBefore,
          minutesDelta: 2,
        }),
      ]);

      const rawNextPrompt = session.finished
        ? null
        : getNextDiagnosticQuestion(session, { irtStatsByTopic });
      session.pendingPrompt = rawNextPrompt
        ? {
            topicId: rawNextPrompt.topicId,
            templateId: rawNextPrompt.instance.templateId,
            seed: rawNextPrompt.instance.seed,
            difficulty: rawNextPrompt.instance.difficulty,
            regionCode: session.regionCode,
          }
        : undefined;

      const summary = session.finished ? summarizeDiagnosis(session) : null;

      if (summary) {
        for (const rootId of summary.weakRootIds) {
          await db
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

      await db
        .update(diagnosticSessions)
        .set({
          stateJson: session,
          weakRootsJson: summary?.weakRootIds ?? [],
          updatedAt: nowIso,
        })
        .where(eq(diagnosticSessions.id, sessionId));

      // Sanitize history instances in client-visible session copy while revealing the just-graded item
      const publicNextPrompt = rawNextPrompt
        ? {
            ...rawNextPrompt,
            instance: toPublicQuestionInstance(rawNextPrompt.instance),
          }
        : null;

      return NextResponse.json({
        ok: true,
        session: {
          ...session,
          pendingPrompt: undefined,
        },
        gradedInstance: {
          ...authoritativeInstance,
          answerRevealed: true,
        },
        expectedAnswer: authoritativeInstance.answer,
        outcome,
        nextPrompt: publicNextPrompt,
        summary,
        syncResult,
      });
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
