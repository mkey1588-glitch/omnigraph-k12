import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, runDbTransaction } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { studentTopicStates, wrongQuestions } from "@/db/schema";
import type { GeneratedQuestionInstance, RegionCode } from "@/types/taxonomy";
import { sanitizeSvgDiagram } from "@/lib/i18n";
import { generateQuestion } from "@/lib/engines/item-generator";
import { gradeQuestionResponse } from "@/lib/engines/grader";
import {
  scheduleFsrsReview,
  type FsrsRating,
  type WrongQuestionStatus,
} from "@/lib/engines/fsrs-engine";
import { recordStudentAttemptAndCalibrateIrt } from "@/lib/record-irt-attempt";
import {
  authorizeStudentAccess,
  toPublicQuestionInstance,
} from "@/lib/auth/session";
import { syncStudentProgressSideEffects } from "@/lib/progress-sync";

type ActiveTwinPromptWithVariant = NonNullable<
  GeneratedQuestionInstance["_activeTwinPrompt"]
> & {
  variantIndex?: number;
};

export async function POST(req: Request) {
  try {
    await ensureSeeded(false);
    const body = await req.json();
    const action = String(body.action ?? "");

    // 1. Spawn a brand-new anti-memorization Twin Variant (stores one-time server baseSeed + variantIndex, strips answer & seed!)
    if (action === "spawn_twin" || action === "generate_twin") {
      const wrongQuestionId = String(
        body.wrongQuestionId ?? body.wrongId ?? ""
      ).trim();
      const regionCode = ((body.regionCode as RegionCode) || "CN") as RegionCode;

      if (!wrongQuestionId) {
        return NextResponse.json(
          { ok: false, error: "wrongQuestionId is required." },
          { status: 400 }
        );
      }

      const spawnOutcome = await runDbTransaction(async (tx) => {
        const rows = await tx
          .select()
          .from(wrongQuestions)
          .where(eq(wrongQuestions.id, wrongQuestionId));

        if (!rows[0]) {
          return {
            status: 404,
            payload: { ok: false, error: "Wrong question record not found." },
          };
        }

        const wq = rows[0];
        const access = await authorizeStudentAccess(req, wq.studentId);
        if (!access.allowed) {
          return {
            status: access.status ?? 403,
            payload: { ok: false, error: access.reason ?? "Forbidden" },
          };
        }

        const baseSeed = `twin_${wq.id}_${crypto.randomUUID()}`;
        const rawTwin = generateQuestion({
          templateId: wq.templateId,
          topicId: wq.topicId,
          difficulty: "standard",
          regionCode,
          seed: baseSeed,
          variantIndex: 0,
        });
        const twinInstance: GeneratedQuestionInstance = {
          ...rawTwin,
          svgDiagram: rawTwin.svgDiagram
            ? sanitizeSvgDiagram(rawTwin.svgDiagram)
            : undefined,
        };

        const rawSnap =
          typeof wq.questionSnapshotJson === "string"
            ? (JSON.parse(wq.questionSnapshotJson) as GeneratedQuestionInstance)
            : wq.questionSnapshotJson;

        const activeTwinPrompt: ActiveTwinPromptWithVariant = {
          templateId: twinInstance.templateId,
          seed: baseSeed,
          variantIndex: 0,
          difficulty: twinInstance.difficulty,
          regionCode,
          issuedAtMs: Date.now(),
        };

        const updatedSnapshot: GeneratedQuestionInstance = {
          ...rawSnap,
          _activeTwinPrompt: activeTwinPrompt,
        };

        await tx
          .update(wrongQuestions)
          .set({ questionSnapshotJson: updatedSnapshot })
          .where(eq(wrongQuestions.id, wq.id));

        return {
          status: 200,
          payload: {
            ok: true,
            twinInstance: toPublicQuestionInstance(twinInstance),
          },
        };
      });

      return NextResponse.json(spawnOutcome.payload, {
        status: spawnOutcome.status,
      });
    }

    // 2. Grade Twin Variant attempt atomically on the server & update FSRS DSR + Twin-Clearance Streak
    if (action === "submit_twin" || action === "submit_retest") {
      const wrongQuestionId = String(
        body.wrongQuestionId ?? body.wrongId ?? ""
      ).trim();
      const userAnswer = String(body.userAnswer ?? "");

      if (!wrongQuestionId) {
        return NextResponse.json(
          { ok: false, error: "wrongQuestionId is required." },
          { status: 400 }
        );
      }

      const rawRating = Number(body.selfRating ?? 3);
      if (
        body.selfRating !== undefined &&
        (!Number.isInteger(rawRating) || rawRating < 1 || rawRating > 4)
      ) {
        return NextResponse.json(
          {
            ok: false,
            error: "Invalid selfRating: must be an integer 1, 2, 3, or 4.",
          },
          { status: 400 }
        );
      }
      const requestedRating: FsrsRating =
        rawRating === 1 || rawRating === 2 || rawRating === 3 || rawRating === 4
          ? rawRating
          : 3;

      const txOutcome = await runDbTransaction(async (tx) => {
        const rows = await tx
          .select()
          .from(wrongQuestions)
          .where(eq(wrongQuestions.id, wrongQuestionId));

        if (!rows[0]) {
          return {
            status: 404,
            payload: { ok: false, error: "Wrong question not found." },
          };
        }

        const wq = rows[0];
        const access = await authorizeStudentAccess(req, wq.studentId);
        if (!access.allowed) {
          return {
            status: access.status ?? 403,
            payload: { ok: false, error: access.reason ?? "Forbidden" },
          };
        }

        const rawSnap =
          typeof wq.questionSnapshotJson === "string"
            ? (JSON.parse(wq.questionSnapshotJson) as GeneratedQuestionInstance)
            : wq.questionSnapshotJson;
        const activeTwinSpec = rawSnap?._activeTwinPrompt as
          | ActiveTwinPromptWithVariant
          | undefined;

        if (!activeTwinSpec || !activeTwinSpec.seed) {
          return {
            status: 409,
            payload: {
              ok: false,
              error:
                "No active twin variant issued for this card. Call spawn_twin first (replay blocked).",
            },
          };
        }

        // Regenerate authoritative twin question on the server (exact match to shown twin via stripped baseSeed + variantIndex!)
        const cleanTwinSeed = activeTwinSpec.seed.replace(/#\d+$/, "");
        const rawAuthoritative = generateQuestion({
          templateId: activeTwinSpec.templateId,
          topicId: wq.topicId,
          difficulty: activeTwinSpec.difficulty,
          regionCode: activeTwinSpec.regionCode,
          seed: cleanTwinSeed,
          variantIndex: activeTwinSpec.variantIndex ?? 0,
        });
        const authoritativeTwin: GeneratedQuestionInstance = {
          ...rawAuthoritative,
          svgDiagram: rawAuthoritative.svgDiagram
            ? sanitizeSvgDiagram(rawAuthoritative.svgDiagram)
            : undefined,
        };

        const grade = gradeQuestionResponse(authoritativeTwin, userAnswer);
        const effectiveRating: FsrsRating = grade.isCorrect
          ? (Math.max(2, Math.min(4, requestedRating)) as FsrsRating)
          : 1;

        const scheduled = scheduleFsrsReview(
          {
            difficulty: wq.fsrsDifficulty,
            stability: wq.fsrsStability,
            reps: wq.reps,
            lapses: wq.lapses,
            twinClearStreak: wq.twinClearStreak,
            status: wq.status as WrongQuestionStatus,
            lastReviewedAt: wq.lastReviewedAt,
            nextReviewAt: wq.nextReviewAt,
          },
          effectiveRating
        );

        // Atomically consume `_activeTwinPrompt` inside `tx` so concurrent `Promise.all` replays receive HTTP 409!
        const { _activeTwinPrompt: _consumed, ...restSnapshot } = rawSnap;
        void _consumed;
        const consumedSnapshot = restSnapshot as GeneratedQuestionInstance;

        await tx
          .update(wrongQuestions)
          .set({
            questionSnapshotJson: consumedSnapshot,
            status: scheduled.status,
            fsrsDifficulty: scheduled.difficulty,
            fsrsStability: scheduled.stability,
            reps: scheduled.reps,
            lapses: scheduled.lapses,
            twinClearStreak: scheduled.twinClearStreak,
            lastReviewedAt: scheduled.lastReviewedAt,
            nextReviewAt: scheduled.nextReviewAt,
          })
          .where(eq(wrongQuestions.id, wrongQuestionId));

        const stRows = await tx
          .select()
          .from(studentTopicStates)
          .where(
            and(
              eq(studentTopicStates.studentId, wq.studentId),
              eq(studentTopicStates.topicId, wq.topicId)
            )
          );

        const prevState = stRows[0];
        const pMasteryBefore = prevState?.pMastery ?? 0.35;
        let pMasteryAfter = pMasteryBefore;
        const alreadyMasteredBefore = new Set<string>(
          prevState &&
          (prevState.status === "mastered" ||
            prevState.status === "inferred_mastered")
            ? [wq.topicId]
            : []
        );
        const newlyMasteredTopicIds: string[] = [];

        if (grade.isCorrect) {
          if (prevState) {
            const upgradedStatus =
              scheduled.status === "cleared"
                ? "mastered"
                : prevState.status === "weak"
                  ? "shaky"
                  : prevState.status;
            if (
              upgradedStatus === "mastered" &&
              !alreadyMasteredBefore.has(wq.topicId)
            ) {
              newlyMasteredTopicIds.push(wq.topicId);
            }
            const upgradedPMastery =
              scheduled.status === "cleared"
                ? Math.max(0.88, prevState.pMastery)
                : Math.min(0.95, prevState.pMastery + 0.16);
            pMasteryAfter = Math.round(upgradedPMastery * 100) / 100;
            await tx
              .update(studentTopicStates)
              .set({
                status: upgradedStatus,
                pMastery: pMasteryAfter,
                isRootCause:
                  scheduled.status === "cleared" ? false : prevState.isRootCause,
                fsrsDifficulty: scheduled.difficulty,
                fsrsStability: scheduled.stability,
                lastPracticedAt: scheduled.lastReviewedAt,
                nextReviewAt: scheduled.nextReviewAt,
              })
              .where(
                and(
                  eq(studentTopicStates.studentId, wq.studentId),
                  eq(studentTopicStates.topicId, wq.topicId)
                )
              );
          } else if (scheduled.status === "cleared") {
            pMasteryAfter = 0.9;
            await tx.insert(studentTopicStates).values({
              studentId: wq.studentId,
              topicId: wq.topicId,
              status: "mastered",
              pMastery: pMasteryAfter,
              attemptsCount: 3,
              correctCount: 3,
              isRootCause: false,
              fsrsDifficulty: scheduled.difficulty,
              fsrsStability: scheduled.stability,
              lastPracticedAt: scheduled.lastReviewedAt,
              nextReviewAt: scheduled.nextReviewAt,
            });
            newlyMasteredTopicIds.push(wq.topicId);
          } else {
            pMasteryAfter = Math.min(0.8, pMasteryBefore + 0.15);
          }
        } else {
          pMasteryAfter = Math.max(0.15, pMasteryBefore - 0.08);
        }

        await recordStudentAttemptAndCalibrateIrt({
          studentId: wq.studentId,
          regionCode: activeTwinSpec.regionCode,
          topicId: wq.topicId,
          templateId: authoritativeTwin.templateId,
          difficulty: authoritativeTwin.difficulty,
          isCorrect: grade.isCorrect,
          pMasteryBefore,
          pMasteryAfter,
        });
        const syncResult = await syncStudentProgressSideEffects({
          studentId: wq.studentId,
          newlyMasteredTopicIds,
          alreadyMasteredBeforeAttempt: alreadyMasteredBefore,
          minutesDelta: 2,
        });

        return {
          status: 200,
          payload: {
            ok: true,
            grade,
            grading: grade,
            gradedTwinInstance: {
              ...authoritativeTwin,
              seed: "",
              answerRevealed: true,
            },
            scheduled,
            syncResult,
          },
        };
      });

      return NextResponse.json(txOutcome.payload, {
        status: txOutcome.status,
      });
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported wrong-book action." },
      { status: 400 }
    );
  } catch (error) {
    console.error("Wrong-book API error:", error);
    return NextResponse.json(
      { ok: false, error: "Internal wrong-book service error." },
      { status: 500 }
    );
  }
}
