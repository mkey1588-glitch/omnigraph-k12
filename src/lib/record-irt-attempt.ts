import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { runDbTransaction } from "@/db";
import { attemptLogs, irtItemStats } from "@/db/schema";
import type { DifficultyTier, RegionCode } from "@/types/taxonomy";
import { computeAnonToken } from "./engines/privacy-shield";
import {
  calibrateIrtAfterAttempt,
  masteryToTheta,
  priorBetaForDifficulty,
} from "./engines/irt-engine";
import { ALL_CANONICAL_TOPICS } from "@/data/canonical-graph";

export async function recordStudentAttemptAndCalibrateIrt(params: {
  studentId: string;
  regionCode: RegionCode;
  topicId: string;
  templateId: string;
  difficulty: DifficultyTier;
  isCorrect: boolean;
  pMasteryBefore?: number;
  pMasteryAfter: number;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const anonToken = computeAnonToken(params.studentId, params.regionCode);
  const safeAfter = Number.isFinite(params.pMasteryAfter) ? params.pMasteryAfter : 0.45;
  const safeBefore = Number.isFinite(params.pMasteryBefore)
    ? (params.pMasteryBefore as number)
    : safeAfter;

  const priorStudentTheta = masteryToTheta(safeBefore);
  const postStudentTheta = masteryToTheta(safeAfter);
  const topic = ALL_CANONICAL_TOPICS.find((t) => t.id === params.topicId);
  const prior = priorBetaForDifficulty(params.difficulty, topic?.baselineGrade ?? 8);

  await runDbTransaction(async (tx) => {
    await tx.insert(attemptLogs).values({
      id: `att_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
      studentAnonToken: anonToken,
      studentId: params.studentId,
      topicId: params.topicId,
      templateId: params.templateId,
      isCorrect: params.isCorrect,
      pMasteryAfter: Math.round(safeAfter * 1000) / 1000,
      thetaEstimate: postStudentTheta,
      createdAt: nowIso,
    });

    const existing = await tx
      .select()
      .from(irtItemStats)
      .where(eq(irtItemStats.templateId, params.templateId));

    const baseRecord = existing[0] ?? {
      templateId: params.templateId,
      topicId: params.topicId,
      priorBeta: prior,
      calibratedBeta: prior,
      discriminationAlpha: 1.1,
      attempts: 0,
      correct: 0,
    };

    const calibrated = calibrateIrtAfterAttempt(
      baseRecord,
      priorStudentTheta,
      params.isCorrect
    );

    if (existing[0]) {
      await tx
        .update(irtItemStats)
        .set({
          calibratedBeta: calibrated.calibratedBeta,
          discriminationAlpha: calibrated.discriminationAlpha,
          attempts: calibrated.attempts,
          correct: calibrated.correct,
          updatedAt: nowIso,
        })
        .where(eq(irtItemStats.templateId, params.templateId));
    } else {
      await tx.insert(irtItemStats).values({
        templateId: params.templateId,
        topicId: params.topicId,
        priorBeta: prior,
        calibratedBeta: calibrated.calibratedBeta,
        discriminationAlpha: calibrated.discriminationAlpha,
        attempts: calibrated.attempts,
        correct: calibrated.correct,
        updatedAt: nowIso,
      });
    }
  });
}
