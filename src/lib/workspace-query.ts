import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { ensureSeeded } from "@/db/seed";
import {
  attemptLogs,
  classMemberships,
  classrooms,
  customSchoolEdges,
  customSchoolQuestions,
  differentiatedAssignments,
  irtItemStats,
  parentChildLinks,
  privacyAuditLogs,
  studentTopicStates,
  studyPacts,
  userAuthProfiles,
  users,
  wrongQuestions,
} from "@/db/schema";
import { CANONICAL_EDGES, type EdgeSeedDefinition } from "@/data/canonical-graph";
import { computeRetrievability, getElapsedDays } from "@/lib/engines/fsrs-engine";
import { validateCustomEdgeAcyclic } from "@/lib/engines/irt-engine";
import {
  DEMO_SEED_USER_IDS,
  extractCreatorUserId,
  isDemoUserId,
  parseSessionFromRequest,
} from "@/lib/auth/session";
import { sanitizeSvgDiagram } from "@/lib/i18n";
import { computeAnonToken } from "@/lib/engines/privacy-shield";
import { evaluateAssignmentAndPactSync } from "@/lib/progress-sync";
import type { EdgeRelationType, RegionCode } from "@/types/taxonomy";

export async function loadMergedGraphEdges(allowedTeacherIds?: Set<string>): Promise<{
  customEdgesRows: Array<typeof customSchoolEdges.$inferSelect>;
  extraEdges: EdgeSeedDefinition[];
  mergedEdges: EdgeSeedDefinition[];
}> {
  const allCustomRows = await db.select().from(customSchoolEdges);
  const filteredRows = allowedTeacherIds
    ? allCustomRows.filter(
        (ce) =>
          ce.id === "cse_chem_molar_rational" ||
          allowedTeacherIds.has(extractCreatorUserId(ce.createdBy))
      )
    : allCustomRows.filter(
        (ce) =>
          ce.id === "cse_chem_molar_rational" ||
          extractCreatorUserId(ce.createdBy) === "tch_wang"
      );

  // Prioritize real non-demo teacher edges ahead of demo seed edges so a real teacher's valid custom edge is never blocked by demo `tch_wang` edges
  const prioritizedRows = [...filteredRows].sort((a, b) => {
    const aDemo =
      a.id === "cse_chem_molar_rational" ||
      isDemoUserId(extractCreatorUserId(a.createdBy));
    const bDemo =
      b.id === "cse_chem_molar_rational" ||
      isDemoUserId(extractCreatorUserId(b.createdBy));
    return Number(aDemo) - Number(bDemo);
  });

  const existingEdgeKey = new Set(
    CANONICAL_EDGES.map((e) => `${e.topicId}::${e.prerequisiteId}`)
  );
  const customEdgesRows: Array<typeof customSchoolEdges.$inferSelect> = [];
  const extraEdges: EdgeSeedDefinition[] = [];
  const runningGraph = CANONICAL_EDGES.map((e) => ({
    topicId: e.topicId,
    prerequisiteId: e.prerequisiteId,
  }));

  for (const ce of prioritizedRows) {
    const key = `${ce.topicId}::${ce.prerequisiteId}`;
    if (existingEdgeKey.has(key)) {
      customEdgesRows.push(ce);
      continue;
    }
    const acyclic = validateCustomEdgeAcyclic(runningGraph, {
      topicId: ce.topicId,
      prerequisiteId: ce.prerequisiteId,
    });
    if (!acyclic.ok) continue;
    existingEdgeKey.add(key);
    runningGraph.push({
      topicId: ce.topicId,
      prerequisiteId: ce.prerequisiteId,
    });
    customEdgesRows.push(ce);
    extraEdges.push({
      topicId: ce.topicId,
      prerequisiteId: ce.prerequisiteId,
      relationType: (ce.relationType as EdgeRelationType) || "hard",
      reason: {
        "zh-CN": ce.reasonZh,
        en: ce.reasonEn,
      },
    });
  }

  return {
    customEdgesRows,
    extraEdges,
    mergedEdges: [...CANONICAL_EDGES, ...extraEdges],
  };
}

/**
 * Builds the tenant-scoped dynamic workspace payload for the current session actor.
 * - Built-in sandbox demo personas (`DEMO_SEED_USER_IDS`) remain available for interactive switching.
 * - Real registered accounts are strictly isolated: private inviteCodes, school question answer keys,
 *   custom DAG edges, and minor privacy audit logs are never leaked across tenants.
 */
export async function buildScopedWorkspacePayload(req: Request) {
  await ensureSeeded(false);
  const session = parseSessionFromRequest(req);

  const allowedUserSet = new Set<string>(DEMO_SEED_USER_IDS);
  const allowedStudentSet = new Set<string>(
    DEMO_SEED_USER_IDS.filter((id) => id.startsWith("stu_"))
  );
  const allowedTeacherSet = new Set<string>(["tch_wang"]);

  if (session && !session.demo && !isDemoUserId(session.uid)) {
    allowedUserSet.add(session.uid);
    if (session.role === "student") {
      allowedStudentSet.add(session.uid);
      const enrolled = await db
        .select()
        .from(classMemberships)
        .where(eq(classMemberships.studentId, session.uid));
      if (enrolled.length > 0) {
        const enrolledClasses = await db
          .select()
          .from(classrooms)
          .where(
            inArray(
              classrooms.id,
              enrolled.map((m) => m.classId)
            )
          );
        for (const cl of enrolledClasses) {
          allowedTeacherSet.add(cl.teacherId);
          allowedUserSet.add(cl.teacherId);
        }
      }
    } else if (session.role === "parent") {
      const childLinks = await db
        .select()
        .from(parentChildLinks)
        .where(eq(parentChildLinks.parentId, session.uid));
      for (const link of childLinks) {
        allowedUserSet.add(link.studentId);
        allowedStudentSet.add(link.studentId);
      }
      if (childLinks.length > 0) {
        const enrolled = await db
          .select()
          .from(classMemberships)
          .where(inArray(classMemberships.studentId, [...allowedStudentSet]));
        if (enrolled.length > 0) {
          const enrolledClasses = await db
            .select()
            .from(classrooms)
            .where(
              inArray(
                classrooms.id,
                enrolled.map((m) => m.classId)
              )
            );
          for (const cl of enrolledClasses) {
            allowedTeacherSet.add(cl.teacherId);
            allowedUserSet.add(cl.teacherId);
          }
        }
      }
    } else if (session.role === "teacher") {
      allowedTeacherSet.add(session.uid);
      const taughtClasses = await db
        .select({ id: classrooms.id })
        .from(classrooms)
        .where(eq(classrooms.teacherId, session.uid));
      const classIds = taughtClasses.map((c) => c.id);
      if (classIds.length > 0) {
        const roster = await db
          .select()
          .from(classMemberships)
          .where(inArray(classMemberships.classId, classIds));
        for (const m of roster) {
          allowedUserSet.add(m.studentId);
          allowedStudentSet.add(m.studentId);
        }
      }
    }
  }

  const allowedUsers = [...allowedUserSet];
  const allowedStudents = [...allowedStudentSet];

  const [
    scopedUsers,
    allClassrooms,
    scopedMemberships,
    scopedParentLinks,
    scopedStates,
    scopedWrongQuestions,
    allAssignments,
    scopedAuthProfiles,
    scopedStudyPacts,
    edgeBundle,
    allCustomQuestions,
    allIrtStats,
    scopedAttemptLogs,
    recentPrivacyLogs,
  ] = await Promise.all([
    db.select().from(users).where(inArray(users.id, allowedUsers)),
    db.select().from(classrooms),
    db
      .select()
      .from(classMemberships)
      .where(inArray(classMemberships.studentId, allowedStudents)),
    db
      .select()
      .from(parentChildLinks)
      .where(inArray(parentChildLinks.studentId, allowedStudents)),
    db
      .select()
      .from(studentTopicStates)
      .where(inArray(studentTopicStates.studentId, allowedStudents)),
    db
      .select()
      .from(wrongQuestions)
      .where(inArray(wrongQuestions.studentId, allowedStudents)),
    db.select().from(differentiatedAssignments),
    db
      .select()
      .from(userAuthProfiles)
      .where(inArray(userAuthProfiles.userId, allowedUsers)),
    db
      .select()
      .from(studyPacts)
      .where(inArray(studyPacts.studentId, allowedStudents)),
    loadMergedGraphEdges(allowedTeacherSet),
    db.select().from(customSchoolQuestions),
    db.select().from(irtItemStats),
    db
      .select()
      .from(attemptLogs)
      .where(inArray(attemptLogs.studentId, allowedStudents))
      .orderBy(desc(attemptLogs.createdAt))
      .limit(120),
    db
      .select()
      .from(privacyAuditLogs)
      .orderBy(desc(privacyAuditLogs.timestamp))
      .limit(80),
  ]);

  const enrolledClassIds = new Set(scopedMemberships.map((m) => m.classId));
  const scopedClassrooms = allClassrooms
    .filter(
      (cl) =>
        cl.id === "cls_global_g9" ||
        allowedTeacherSet.has(cl.teacherId) ||
        enrolledClassIds.has(cl.id)
    )
    .map((cl) => {
      const canSeeInviteCode =
        cl.id === "cls_global_g9" ||
        (session?.role === "teacher" && session.uid === cl.teacherId);
      return {
        ...cl,
        inviteCode: canSeeInviteCode ? cl.inviteCode : "",
      };
    });

  const now = new Date();
  const enrichedWrongQuestions = scopedWrongQuestions.map((wq) => {
    const elapsed = getElapsedDays(wq.lastReviewedAt, now);
    const retrievability = computeRetrievability(wq.fsrsStability, elapsed);
    const isDue =
      wq.status !== "cleared" &&
      new Date(wq.nextReviewAt).getTime() <= now.getTime() + 6 * 3600 * 1000;
    const rawSnap = wq.questionSnapshotJson;
    const cleanSnap = {
      ...rawSnap,
      svgDiagram: rawSnap.svgDiagram
        ? sanitizeSvgDiagram(rawSnap.svgDiagram)
        : undefined,
      _activeTwinPrompt: undefined,
    };
    return {
      ...wq,
      questionSnapshotJson: cleanSnap,
      retrievability,
      isDue,
    };
  });

  const isTeacherSession = session?.role === "teacher";
  const scopedAssignments = allAssignments
    .filter(
      (a) =>
        allowedTeacherSet.has(a.teacherId) &&
        (isTeacherSession ||
          a.teacherId === "tch_wang" ||
          a.assignedStudentIdsJson.some((sid) => allowedStudentSet.has(sid)))
    )
    .map((a) => {
      if (isTeacherSession && a.teacherId === session?.uid) return a;
      if (a.teacherId === "tch_wang") return a;
      return {
        ...a,
        assignedStudentIdsJson: a.assignedStudentIdsJson.filter((sid) =>
          allowedStudentSet.has(sid)
        ),
        completedStudentIdsJson: a.completedStudentIdsJson.filter((sid) =>
          allowedStudentSet.has(sid)
        ),
      };
    });

  const scopedCustomQuestions = allCustomQuestions
    .filter(
      (cq) =>
        cq.id === "csq_ohm_bridge_1" ||
        allowedTeacherSet.has(extractCreatorUserId(cq.createdBy))
    )
    .map((cq) => {
      const ownerId = extractCreatorUserId(cq.createdBy);
      const canSeeAnswer =
        isTeacherSession &&
        (session?.uid === ownerId || (session?.demo && ownerId === "tch_wang"));
      if (canSeeAnswer) return cq;
      return {
        ...cq,
        answer: "",
        explanationZh: "",
      };
    });

  const allowedAnonTokens = new Set<string>(
    scopedAuthProfiles.map((p) => p.anonymousToken)
  );
  for (const demoUid of DEMO_SEED_USER_IDS) {
    const u = scopedUsers.find((x) => x.id === demoUid);
    if (u) {
      allowedAnonTokens.add(computeAnonToken(demoUid, u.regionCode as RegionCode));
    }
  }
  const scopedPrivacyLogs = recentPrivacyLogs
    .filter(
      (log) =>
        log.id === "pal_seed_1" ||
        log.id === "pal_seed_2" ||
        allowedAnonTokens.has(log.actorAnonToken)
    )
    .slice(0, 40);

  const safeAuthProfiles = scopedAuthProfiles.map((p) => ({
    userId: p.userId,
    loginHandle: p.loginHandle,
    hasKidPin: Boolean(p.kidPin),
    anonymousToken: p.anonymousToken,
    ageGroup: p.ageGroup,
    parentConsentVerified: p.parentConsentVerified,
    privacyRegime: p.privacyRegime,
  }));

  const userRegionById = new Map<string, RegionCode>(
    scopedUsers.map((u) => [u.id, (u.regionCode as RegionCode) || "CN"])
  );
  const projectedStudyPacts = scopedStudyPacts.map((pact) => {
    const sync = evaluateAssignmentAndPactSync({
      studentId: pact.studentId,
      masteredTopicIds: new Set<string>(),
      newlyMasteredCount: 0,
      minutesDelta: 0,
      assignments: [],
      regionCode: userRegionById.get(pact.studentId) ?? "CN",
      now,
      pact,
    });
    if (!sync.updatedPact) return pact;
    return {
      ...pact,
      todayUsedMinutes: sync.updatedPact.todayUsedMinutes,
      completedNodesThisWeek: sync.updatedPact.completedNodesThisWeek,
      badgeUnlocked: sync.updatedPact.badgeUnlocked,
    };
  });

  return {
    edges: edgeBundle.mergedEdges,
    users: scopedUsers,
    classrooms: scopedClassrooms,
    classMemberships: scopedMemberships,
    parentChildLinks: scopedParentLinks,
    studentStates: scopedStates,
    wrongQuestions: enrichedWrongQuestions,
    assignments: scopedAssignments,
    authProfiles: safeAuthProfiles,
    studyPacts: projectedStudyPacts,
    customEdges: edgeBundle.customEdgesRows,
    customQuestions: scopedCustomQuestions,
    irtStats: allIrtStats,
    attemptLogs: scopedAttemptLogs,
    privacyAuditLogs: scopedPrivacyLogs,
    sessionActor: session
      ? {
          userId: session.uid,
          role: session.role,
          regionCode: session.reg,
          isDemo: session.demo,
        }
      : null,
  };
}
