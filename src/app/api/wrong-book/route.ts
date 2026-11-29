import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { studentTopicStates, wrongQuestions } from "@/db/schema";
import type { RegionCode } from "@/types/taxonomy";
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

export async function POST(req: Request) {
  try {
    await ensureSeeded(false);
    const body = await req.json();
    const action = String(body.action ?? "");

    // 1. Spawn a brand-new anti-memorization Twin Variant (stores one-time server seed, strips answer!)
    if (action === "spawn_twin") {
      const wrongQuestionId = String(
        body.wrongQuestionId ?? body.wrongId ?? ""
      ).trim();
      const regionCode = ((body.regionCode as RegionCode) || "CN") as RegionCode;
      const variantIndex = Number.isFinite(Number(body.variantIndex))
        ? Number(body.variantIndex)
        : crypto.randomInt(1, 999);

      const rows = await db
        .select()
        .from(wrongQuestions)
        .where(eq(wrongQuestions.id, wrongQuestionId));

      if (!rows[0]) {
        return NextResponse.json(
          { ok: false, error: "Wrong question record not found." },
          { status: 404 }
        );
      }

      const wq = rows[0];
      const access = await authorizeStudentAccess(req, wq.studentId);
      if (!access.allowed) {
        return NextResponse.json(
          { ok: false, error: access.reason ?? "Forbidden" },
          { status: 403 }
        );
      }

      const twinSeed = `twin_${wq.id}_${Date.now()}_${crypto
        .randomBytes(3)
        .toString("hex")}::v${variantIndex}`;
      const twinInstance = generateQuestion({
        templateId: wq.templateId,
        topicId: wq.topicId,
        difficulty: "standard",
        regionCode,
        seed: twinSeed,
      });

      const updatedSnapshot = {
        ...wq.questionSnapshotJson,
        _activeTwinPrompt: {
          templateId: twinInstance.templateId,
          seed: twinInstance.seed,
          difficulty: twinInstance.difficulty,
          regionCode,
          issuedAtMs: Date.now(),
        },
      };

      await db
        .update(wrongQuestions)
        .set({ questionSnapshotJson: updatedSnapshot })
        .where(eq(wrongQuestions.id, wq.id));

      return NextResponse.json({
        ok: true,
        twinInstance: toPublicQuestionInstance(twinInstance),
      });
    }

    // 2. Grade Twin Variant attempt on the server & update FSRS DSR + Twin-Clearance Streak
    if (action === "submit_twin" || action === "submit_retest") {
      const wrongQuestionId = String(
        body.wrongQuestionId ?? body.wrongId ?? ""
      ).trim();
      const userAnswer = String(body.userAnswer ?? "");

      const rawRating = Number(body.selfRating ?? 3);
      if (
        body.selfRating !== undefined &&
        (!Number.isInteger(rawRating) || rawRating < 1 || rawRating > 4)
      ) {
        return NextResponse.json(
          { ok: false, error: "Invalid selfRating: must be an integer 1, 2, 3, or 4." },
          { status: 400 }
        );
      }
      const requestedRating: FsrsRating =
        rawRating === 1 || rawRating === 2 || rawRating === 3 || rawRating === 4
          ? rawRating
          : 3;

      const rows = await db
        .select()
        .from(wrongQuestions)
        .where(eq(wrongQuestions.id, wrongQuestionId));

      if (!rows[0]) {
        return NextResponse.json(
          { ok: false, error: "Wrong question not found." },
          { status: 404 }
        );
      }

      const wq = rows[0];
      const access = await authorizeStudentAccess(req, wq.studentId);
      if (!access.allowed) {
        return NextResponse.json(
          { ok: false, error: access.reason ?? "Forbidden" },
          { status: 403 }
        );
      }

      const activeTwinSpec = wq.questionSnapshotJson?._activeTwinPrompt;
      if (!activeTwinSpec) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "No active twin variant issued for this card. Call spawn_twin first (replay blocked).",
          },
          { status: 409 }
        );
      }

      // Regenerate authoritative twin question on the server (ignores forged client `twinInstance.answer`!)
      const authoritativeTwin = generateQuestion({
        templateId: activeTwinSpec.templateId,
        topicId: wq.topicId,
        difficulty: activeTwinSpec.difficulty,
        regionCode: activeTwinSpec.regionCode,
        seed: activeTwinSpec.seed,
      });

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

      // Consume `_activeTwinPrompt` immediately so a single twin seed can NEVER be replayed 3x!
      const consumedSnapshot = {
        ...wq.questionSnapshotJson,
        _activeTwinPrompt: undefined,
      };

      await db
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

      const stRows = await db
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
        (prevState.status === "mastered" || prevState.status === "inferred_mastered")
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
          await db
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
          await db.insert(studentTopicStates).values({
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

      return NextResponse.json({
        ok: true,
        grade,
        gradedTwinInstance: {
          ...authoritativeTwin,
          answerRevealed: true,
        },
        scheduled,
        syncResult,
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
