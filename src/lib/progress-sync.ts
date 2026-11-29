import { eq } from "drizzle-orm";
import { db, runDbTransaction } from "@/db";
import {
  differentiatedAssignments,
  irtItemStats,
  questionTemplates,
  studentTopicStates,
  studyPacts,
  users,
} from "@/db/schema";
import { ALL_QUESTION_TEMPLATES } from "@/data/canonical-graph";
import type { DifficultyTier, MasteryStatus, RegionCode } from "@/types/taxonomy";
import type { IrtItemRecord } from "@/lib/engines/irt-engine";

export interface PureAssignmentCandidate {
  id: string;
  targetTopicIds: string[];
  assignedStudentIds: string[];
  completedStudentIds: string[];
}

export interface PureStudyPactCandidate {
  id: string;
  studentId: string;
  dailyLimitMinutes: number;
  todayUsedMinutes: number;
  weeklyTargetNodes: number;
  completedNodesThisWeek: number;
  badgeUnlocked: boolean;
  updatedAt?: string;
}

const REGION_TIMEZONE: Record<RegionCode, string> = {
  CN: "Asia/Shanghai",
  HK: "Asia/Hong_Kong",
  TW: "Asia/Taipei",
  SG: "Asia/Singapore",
  MY: "Asia/Kuala_Lumpur",
  JP: "Asia/Tokyo",
  KR: "Asia/Seoul",
  UK: "Europe/London",
  US: "America/New_York",
};

function getLocalDateParts(date: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
} {
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const str = fmt.format(date);
    const [y, m, d] = str.split("-").map(Number);
    if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
      return { year: y, month: m, day: d };
    }
  } catch {
    // Fallback to UTC below
  }
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

function getLocalDateKey(date: Date, timeZone: string): string {
  const { year, month, day } = getLocalDateParts(date, timeZone);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getLocalIsoWeekKey(date: Date, timeZone: string): string {
  const { year, month, day } = getLocalDateParts(date, timeZone);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utcDate.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function evaluateAssignmentAndPactSync(params: {
  studentId: string;
  masteredTopicIds: Set<string>;
  newlyMasteredCount: number;
  minutesDelta: number;
  assignments: PureAssignmentCandidate[];
  pact?: PureStudyPactCandidate;
  regionCode?: RegionCode;
  now?: Date;
}): {
  assignmentsToComplete: Array<{ id: string; nextCompletedStudentIds: string[] }>;
  updatedPact?: {
    id: string;
    todayUsedMinutes: number;
    completedNodesThisWeek: number;
    badgeUnlocked: boolean;
    badgeNewlyUnlocked: boolean;
  };
} {
  const assignmentsToComplete: Array<{
    id: string;
    nextCompletedStudentIds: string[];
  }> = [];

  for (const asg of params.assignments) {
    if (!asg.assignedStudentIds.includes(params.studentId)) continue;
    if (asg.completedStudentIds.includes(params.studentId)) continue;
    if (asg.targetTopicIds.length === 0) continue;

    const allTargetsMastered = asg.targetTopicIds.every((tid) =>
      params.masteredTopicIds.has(tid)
    );
    if (allTargetsMastered) {
      assignmentsToComplete.push({
        id: asg.id,
        nextCompletedStudentIds: Array.from(
          new Set([...asg.completedStudentIds, params.studentId])
        ),
      });
    }
  }

  let updatedPact:
    | {
        id: string;
        todayUsedMinutes: number;
        completedNodesThisWeek: number;
        badgeUnlocked: boolean;
        badgeNewlyUnlocked: boolean;
      }
    | undefined;

  if (params.pact) {
    const now = params.now ?? new Date();
    const tz = REGION_TIMEZONE[params.regionCode ?? "CN"] ?? "Asia/Shanghai";
    let baseMinutes = params.pact.todayUsedMinutes;
    let baseCompleted = params.pact.completedNodesThisWeek;
    let sameLocalWeek = true;

    if (params.pact.updatedAt) {
      const prevDate = new Date(params.pact.updatedAt);
      if (!Number.isNaN(prevDate.getTime())) {
        if (getLocalDateKey(prevDate, tz) !== getLocalDateKey(now, tz)) {
          baseMinutes = 0;
        }
        if (getLocalIsoWeekKey(prevDate, tz) !== getLocalIsoWeekKey(now, tz)) {
          baseCompleted = 0;
          sameLocalWeek = false;
        }
      }
    }

    const nextMinutes = Math.min(
      180,
      Math.max(0, baseMinutes + Math.max(0, params.minutesDelta))
    );
    const nextCompleted = baseCompleted + Math.max(0, params.newlyMasteredCount);
    const prevBadgeThisWeek = sameLocalWeek && params.pact.badgeUnlocked;
    const nextBadgeUnlocked =
      prevBadgeThisWeek || nextCompleted >= params.pact.weeklyTargetNodes;
    const badgeNewlyUnlocked = !prevBadgeThisWeek && nextBadgeUnlocked;

    updatedPact = {
      id: params.pact.id,
      todayUsedMinutes: nextMinutes,
      completedNodesThisWeek: nextCompleted,
      badgeUnlocked: nextBadgeUnlocked,
      badgeNewlyUnlocked,
    };
  }

  return { assignmentsToComplete, updatedPact };
}

/**
 * Closed-loop side effects triggered whenever a student completes a diagnostic item
 * or clears a Twin Variant in the FSRS Wrong-Question Book:
 * 1. Auto-marks Teacher Differentiated Assignments complete once all target topics reach `mastered`/`inferred_mastered`.
 * 2. Accumulates Parent-Student Study Pact minutes (auto-resetting across calendar days/weeks)
 *    & strictly deduplicated newly mastered nodes inside an atomic DB transaction.
 */
export async function syncStudentProgressSideEffects(params: {
  studentId: string;
  newlyMasteredTopicIds: string[];
  alreadyMasteredBeforeAttempt?: Iterable<string>;
  minutesDelta?: number;
  now?: Date;
}): Promise<{
  autoCompletedAssignmentIds: string[];
  badgeNewlyUnlocked: boolean;
}> {
  const now = params.now ?? new Date();
  const nowIso = now.toISOString();

  return runDbTransaction(async (tx) => {
    const [states, allAssignments, pacts, userRows] = await Promise.all([
      tx
        .select()
        .from(studentTopicStates)
        .where(eq(studentTopicStates.studentId, params.studentId)),
      tx.select().from(differentiatedAssignments),
      tx
        .select()
        .from(studyPacts)
        .where(eq(studyPacts.studentId, params.studentId)),
      tx.select().from(users).where(eq(users.id, params.studentId)),
    ]);

    const masteredSet = new Set<string>();
    for (const s of states) {
      const st = s.status as MasteryStatus;
      if (st === "mastered" || st === "inferred_mastered") {
        masteredSet.add(s.topicId);
      }
    }

    const priorMasteredSet = params.alreadyMasteredBeforeAttempt
      ? new Set<string>(params.alreadyMasteredBeforeAttempt)
      : null;

    const uniqueNewTopics = Array.from(new Set(params.newlyMasteredTopicIds)).filter(
      (tid) => !priorMasteredSet || !priorMasteredSet.has(tid)
    );

    for (const tid of uniqueNewTopics) {
      masteredSet.add(tid);
    }

    const regionCode = (userRows[0]?.regionCode as RegionCode) || "CN";

    const evalRes = evaluateAssignmentAndPactSync({
      studentId: params.studentId,
      masteredTopicIds: masteredSet,
      newlyMasteredCount: uniqueNewTopics.length,
      minutesDelta: params.minutesDelta ?? 2,
      regionCode,
      now,
      assignments: allAssignments.map((a) => ({
        id: a.id,
        targetTopicIds: a.targetTopicIdsJson,
        assignedStudentIds: a.assignedStudentIdsJson,
        completedStudentIds: a.completedStudentIdsJson,
      })),
      pact: pacts[0]
        ? {
            id: pacts[0].id,
            studentId: pacts[0].studentId,
            dailyLimitMinutes: pacts[0].dailyLimitMinutes,
            todayUsedMinutes: pacts[0].todayUsedMinutes,
            weeklyTargetNodes: pacts[0].weeklyTargetNodes,
            completedNodesThisWeek: pacts[0].completedNodesThisWeek,
            badgeUnlocked: pacts[0].badgeUnlocked,
            updatedAt: pacts[0].updatedAt,
          }
        : undefined,
    });

    for (const comp of evalRes.assignmentsToComplete) {
      await tx
        .update(differentiatedAssignments)
        .set({
          completedStudentIdsJson: comp.nextCompletedStudentIds,
        })
        .where(eq(differentiatedAssignments.id, comp.id));
    }

    if (evalRes.updatedPact) {
      await tx
        .update(studyPacts)
        .set({
          todayUsedMinutes: evalRes.updatedPact.todayUsedMinutes,
          completedNodesThisWeek: evalRes.updatedPact.completedNodesThisWeek,
          badgeUnlocked: evalRes.updatedPact.badgeUnlocked,
          updatedAt: nowIso,
        })
        .where(eq(studyPacts.id, evalRes.updatedPact.id));
    }

    return {
      autoCompletedAssignmentIds: evalRes.assignmentsToComplete.map((c) => c.id),
      badgeNewlyUnlocked: evalRes.updatedPact?.badgeNewlyUnlocked ?? false,
    };
  });
}

/**
 * Loads calibrated Elo-IRT 2PL item statistics indexed by `topicId -> difficultyTier`
 * for Maximum Fisher Information (MFI) adaptive question selection.
 */
export async function loadIrtStatsByTopic(): Promise<
  Record<string, Partial<Record<DifficultyTier, IrtItemRecord>>>
> {
  const [statsRows, dbTemplates] = await Promise.all([
    db.select().from(irtItemStats),
    db.select().from(questionTemplates),
  ]);

  const tierByTemplate = new Map<string, DifficultyTier>();
  for (const qt of ALL_QUESTION_TEMPLATES) {
    tierByTemplate.set(qt.id, qt.difficulty);
  }
  for (const qt of dbTemplates) {
    tierByTemplate.set(qt.id, qt.difficulty as DifficultyTier);
  }

  const grouped: Record<string, Partial<Record<DifficultyTier, IrtItemRecord>>> =
    {};
  for (const row of statsRows) {
    const tier = tierByTemplate.get(row.templateId);
    if (!tier) continue;
    if (!grouped[row.topicId]) {
      grouped[row.topicId] = {};
    }
    grouped[row.topicId][tier] = {
      templateId: row.templateId,
      topicId: row.topicId,
      priorBeta: row.priorBeta,
      calibratedBeta: row.calibratedBeta,
      discriminationAlpha: row.discriminationAlpha,
      attempts: row.attempts,
      correct: row.correct,
    };
  }
  return grouped;
}
