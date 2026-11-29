"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  GeneratedQuestionInstance,
  LocaleCode,
  LocalizedText,
  MasteryStatus,
  RegionalAlignmentRecord,
  RegionCode,
  RegionMetadata,
  SubjectId,
  UserRole,
} from "@/types/taxonomy";
import type { SubjectSeed } from "@/data/regions-and-subjects";
import type { TopicSeedDefinition } from "@/data/canonical-topics-math";
import type { EdgeSeedDefinition } from "@/data/canonical-graph";
import {
  LOCALE_OPTIONS,
  getLocalizedGradeLabel,
  getLocalizedRegionProfile,
  getRegionDisplayName,
  localizeAlignment,
  localizeText,
  localizeUserName,
  localizeUserTrack,
  toTraditionalChinese,
  uiPick,
  type LocalizedRegionProfile,
  type UiCopy,
} from "@/lib/i18n";

export interface UserRecord {
  id: string;
  role: UserRole;
  displayName: string;
  avatarEmoji: string;
  regionCode: RegionCode;
  currentGrade: number | null;
  schoolTrack: string | null;
  targetTransitionRegion: RegionCode | null;
}

export interface StudentTopicStateRecord {
  studentId: string;
  topicId: string;
  status: MasteryStatus;
  pMastery: number;
  attemptsCount: number;
  correctCount: number;
  isRootCause: boolean;
  lastMisconception: string | null;
  fsrsDifficulty: number;
  fsrsStability: number;
  lastPracticedAt: string | null;
  nextReviewAt: string | null;
}

export interface EnrichedWrongQuestion {
  id: string;
  studentId: string;
  topicId: string;
  templateId: string;
  questionSnapshotJson: GeneratedQuestionInstance;
  wrongUserAnswer: string;
  misconceptionTag: string | null;
  misconceptionLabel: string | null;
  status: "active" | "reviewing" | "cleared";
  fsrsDifficulty: number;
  fsrsStability: number;
  reps: number;
  lapses: number;
  twinClearStreak: number;
  createdAt: string;
  lastReviewedAt: string;
  nextReviewAt: string;
  retrievability: number;
  isDue: boolean;
}

export interface AssignmentRecord {
  id: string;
  classId: string;
  teacherId: string;
  title: string;
  tier: "foundational" | "standard" | "challenge";
  targetTopicIdsJson: string[];
  assignedStudentIdsJson: string[];
  completedStudentIdsJson: string[];
  dueDate: string;
  createdAt: string;
}

export interface BootstrapPayload {
  regions: RegionMetadata[];
  subjects: SubjectSeed[];
  topics: TopicSeedDefinition[];
  edges: EdgeSeedDefinition[];
  alignments: RegionalAlignmentRecord[];
  users: UserRecord[];
  classrooms: Array<{
    id: string;
    name: string;
    teacherId: string;
    regionCode: RegionCode;
    grade: number;
    subjectId: SubjectId;
    inviteCode: string;
  }>;
  classMemberships: Array<{ classId: string; studentId: string }>;
  parentChildLinks: Array<{
    parentId: string;
    studentId: string;
    relationshipLabel: string;
  }>;
  studentStates: StudentTopicStateRecord[];
  wrongQuestions: EnrichedWrongQuestion[];
  assignments: AssignmentRecord[];
  authProfiles?: Array<{
    userId: string;
    loginHandle: string;
    hasKidPin: boolean;
    anonymousToken: string;
    ageGroup: string;
    parentConsentVerified: boolean;
    privacyRegime: string;
  }>;
  studyPacts?: Array<{
    id: string;
    studentId: string;
    parentId: string;
    dailyLimitMinutes: number;
    todayUsedMinutes: number;
    weeklyTargetNodes: number;
    completedNodesThisWeek: number;
    rewardTitle: string;
    badgeUnlocked: boolean;
    updatedAt: string;
  }>;
  customEdges?: Array<{
    id: string;
    topicId: string;
    prerequisiteId: string;
    relationType: string;
    reasonZh: string;
    reasonEn: string;
    createdBy: string;
    createdAt: string;
  }>;
  customQuestions?: Array<{
    id: string;
    topicId: string;
    difficulty: string;
    promptZh: string;
    promptEn: string;
    latexFormula: string | null;
    choicesJson: string[];
    answer: string;
    explanationZh: string;
    createdBy: string;
    createdAt: string;
  }>;
  irtStats?: Array<{
    templateId: string;
    topicId: string;
    priorBeta: number;
    calibratedBeta: number;
    discriminationAlpha: number;
    attempts: number;
    correct: number;
    updatedAt: string;
  }>;
  attemptLogs?: Array<{
    id: string;
    studentAnonToken: string;
    studentId: string;
    topicId: string;
    templateId: string;
    isCorrect: boolean;
    pMasteryAfter: number;
    thetaEstimate: number;
    createdAt: string;
  }>;
  privacyAuditLogs?: Array<{
    id: string;
    timestamp: string;
    actorAnonToken: string;
    regionCode: string;
    regulation: string;
    endpoint: string;
    redactedFieldsJson: string[];
    payloadPreview: string;
  }>;
}

export interface SessionActorInfo {
  userId: string;
  role: UserRole;
  regionCode: RegionCode;
  isDemo: boolean;
}

interface PlatformContextValue {
  data: BootstrapPayload | null;
  loading: boolean;
  locale: LocaleCode;
  setLocale: (loc: LocaleCode) => void;
  regionCode: RegionCode;
  setRegionCode: (code: RegionCode) => void;
  bilingual: boolean;
  setBilingual: (v: boolean) => void;
  activeRole: UserRole;
  setActiveRole: (r: UserRole) => void | Promise<void>;
  activeStudentId: string;
  setActiveStudentId: (id: string) => void;
  loggedInUserId: string;
  setLoggedInUserId: (id: string) => void;
  sessionActor: SessionActorInfo | null;
  signOut: () => Promise<void>;
  activeRegion: RegionMetadata | undefined;
  activeStudent: UserRecord | undefined;
  refreshData: () => Promise<void>;
  resetDemoData: () => Promise<void>;
  pick: (copy: UiCopy) => string;
  localize: (text: LocalizedText | undefined) => string;
  localizePlain: (text: LocalizedText | undefined) => string;
  userName: (u: { id: string; displayName: string }) => string;
  userTrack: (u: {
    id: string;
    schoolTrack: string | null;
    regionCode: RegionCode;
    currentGrade: number | null;
  }) => string;
  regionName: (code: RegionCode) => string;
  regionProfile: (reg: RegionMetadata) => LocalizedRegionProfile;
  gradeLabel: (grade: number | null | undefined, overrideRegion?: RegionCode) => string;
  getAlignment: (
    topicId: string,
    overrideRegion?: RegionCode
  ) => RegionalAlignmentRecord | undefined;
  getStudentTopicState: (
    topicId: string,
    studentId?: string
  ) => StudentTopicStateRecord | undefined;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

const VALID_LOCALES = new Set<LocaleCode>(["zh-CN", "zh-TW", "en", "ja", "ko", "ms"]);

interface StaticCatalogPayload {
  regions: RegionMetadata[];
  subjects: SubjectSeed[];
  topics: TopicSeedDefinition[];
  canonicalEdges: EdgeSeedDefinition[];
  alignments: RegionalAlignmentRecord[];
}

const DEMO_STUDENT_IDS = new Set([
  "stu_leo",
  "stu_mia",
  "stu_chloe",
  "stu_mei",
  "stu_kenta",
  "stu_minjun",
  "stu_aryan",
]);

const DEMO_ALL_USER_IDS = new Set([
  "stu_leo",
  "stu_mia",
  "stu_chloe",
  "stu_mei",
  "stu_kenta",
  "stu_minjun",
  "stu_aryan",
  "tch_wang",
  "par_lin",
]);

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [locale, setLocaleState] = useState<LocaleCode>("zh-CN");
  const [regionCode, setRegionCodeState] = useState<RegionCode>("CN");
  const [bilingual, setBilingual] = useState<boolean>(false);
  const [activeRole, setActiveRoleState] = useState<UserRole>("student");
  const [activeStudentId, setActiveStudentIdState] = useState<string>("stu_leo");
  const [loggedInUserId, setLoggedInUserIdState] = useState<string>("stu_leo");
  const [sessionActor, setSessionActor] = useState<SessionActorInfo | null>(null);

  const catalogRef = useRef<StaticCatalogPayload | null>(null);
  const hydratedSessionRef = useRef<boolean>(false);
  const prevActorKeyRef = useRef<string | null>(null);
  const dataRef = useRef<BootstrapPayload | null>(null);
  const sessionActorRef = useRef<SessionActorInfo | null>(null);
  const loggedInUserIdRef = useRef<string>("stu_leo");
  const activeStudentIdRef = useRef<string>("stu_leo");

  const setLoggedInUserId = useCallback((id: string) => {
    loggedInUserIdRef.current = id;
    setLoggedInUserIdState(id);
  }, []);

  // Restore saved UI locale preference on client mount
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("omnigraph_locale") as LocaleCode | null;
      if (saved && VALID_LOCALES.has(saved)) {
        setLocaleState(saved);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  // Sync <html lang="..."> dynamically whenever locale changes
  useEffect(() => {
    const opt = LOCALE_OPTIONS.find((o) => o.code === locale);
    if (typeof document !== "undefined" && opt) {
      document.documentElement.lang = opt.htmlLang;
    }
  }, [locale]);

  const setLocale = useCallback((loc: LocaleCode) => {
    setLocaleState(loc);
    try {
      window.localStorage.setItem("omnigraph_locale", loc);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const refreshData = useCallback(async () => {
    try {
      // 1. Fetch Edge-cacheable static curriculum catalog only once per browser session
      if (!catalogRef.current) {
        const catRes = await fetch("/api/catalog");
        const catJson = await catRes.json();
        if (catJson.ok) {
          catalogRef.current = {
            regions: catJson.regions,
            subjects: catJson.subjects,
            topics: catJson.topics,
            canonicalEdges: catJson.canonicalEdges,
            alignments: catJson.alignments,
          };
        }
      }

      // 2. Fetch tenant-scoped dynamic workspace state
      const wsRes = await fetch("/api/me/workspace", { cache: "no-store" });
      const wsJson = await wsRes.json();
      if (wsJson.ok && catalogRef.current) {
        const merged: BootstrapPayload = {
          regions: catalogRef.current.regions,
          subjects: catalogRef.current.subjects,
          topics: catalogRef.current.topics,
          alignments: catalogRef.current.alignments,
          edges: wsJson.edges ?? catalogRef.current.canonicalEdges,
          users: wsJson.users ?? [],
          classrooms: wsJson.classrooms ?? [],
          classMemberships: wsJson.classMemberships ?? [],
          parentChildLinks: wsJson.parentChildLinks ?? [],
          studentStates: wsJson.studentStates ?? [],
          wrongQuestions: wsJson.wrongQuestions ?? [],
          assignments: wsJson.assignments ?? [],
          authProfiles: wsJson.authProfiles,
          studyPacts: wsJson.studyPacts,
          customEdges: wsJson.customEdges,
          customQuestions: wsJson.customQuestions,
          irtStats: wsJson.irtStats,
          attemptLogs: wsJson.attemptLogs,
          privacyAuditLogs: wsJson.privacyAuditLogs,
        };
        dataRef.current = merged;
        setData(merged);
        const actor = (wsJson.sessionActor as SessionActorInfo | null) ?? null;
        sessionActorRef.current = actor;
        setSessionActor(actor);

        if (actor) {
          hydratedSessionRef.current = true;
          const actorKey = `${actor.userId}:${actor.role}`;
          if (prevActorKeyRef.current !== actorKey) {
            prevActorKeyRef.current = actorKey;
            setActiveRoleState(actor.role);
            setLoggedInUserId(actor.userId);
            setRegionCodeState(actor.regionCode);
            if (actor.role === "student") {
              activeStudentIdRef.current = actor.userId;
              setActiveStudentIdState(actor.userId);
            } else if (actor.role === "parent") {
              const linkedChildIds = (wsJson.parentChildLinks ?? [])
                .filter(
                  (l: { parentId: string; studentId: string }) =>
                    l.parentId === actor.userId
                )
                .map(
                  (l: { parentId: string; studentId: string }) => l.studentId
                );
              if (linkedChildIds.length > 0) {
                const nextChildId = linkedChildIds.includes(
                  activeStudentIdRef.current
                )
                  ? activeStudentIdRef.current
                  : linkedChildIds[0];
                activeStudentIdRef.current = nextChildId;
                setActiveStudentIdState(nextChildId);
                if (!actor.isDemo) {
                  const childRec = merged.users.find(
                    (u) => u.id === nextChildId
                  );
                  if (childRec) {
                    setRegionCodeState(childRec.regionCode);
                  }
                }
              }
            }
          } else if (!actor.isDemo && actor.role === "parent") {
            const linkedChildIds = (wsJson.parentChildLinks ?? [])
              .filter(
                (l: { parentId: string; studentId: string }) =>
                  l.parentId === actor.userId
              )
              .map((l: { parentId: string; studentId: string }) => l.studentId);
            if (
              linkedChildIds.length > 0 &&
              !linkedChildIds.includes(activeStudentIdRef.current)
            ) {
              const firstChildId = linkedChildIds[0];
              activeStudentIdRef.current = firstChildId;
              setActiveStudentIdState(firstChildId);
              const childRec = merged.users.find((u) => u.id === firstChildId);
              if (childRec) {
                setRegionCodeState(childRec.regionCode);
              }
            }
          }
        } else if (!hydratedSessionRef.current && !actor) {
          hydratedSessionRef.current = true;
          // Bootstrap initial signed sandbox demo cookie so browser demo interactions are authenticated
          void fetch("/api/auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "switch_demo_persona", userId: "stu_leo" }),
          })
            .then(async (r) => {
              if (r.ok) {
                const demoActor: SessionActorInfo = {
                  userId: "stu_leo",
                  role: "student",
                  regionCode: "CN",
                  isDemo: true,
                };
                prevActorKeyRef.current = "stu_leo:student";
                sessionActorRef.current = demoActor;
                setSessionActor(demoActor);
              }
            })
            .catch(() => undefined);
        }
      }
    } catch (e) {
      console.error("Failed to load split catalog/workspace payload:", e);
    } finally {
      setLoading(false);
    }
  }, [setLoggedInUserId]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const setRegionCode = useCallback(
    (code: RegionCode) => {
      setRegionCodeState(code);
      const reg = data?.regions.find((r) => r.code === code);
      if (reg) {
        setLocale(reg.primaryLocale);
      }
    },
    [data, setLocale]
  );

  // Ensure a real (non-demo) parent never stays stuck on demo "stu_leo" when linked children exist
  useEffect(() => {
    if (
      data &&
      sessionActor &&
      !sessionActor.isDemo &&
      sessionActor.role === "parent"
    ) {
      const linkedChildIds = data.parentChildLinks
        .filter((l) => l.parentId === sessionActor.userId)
        .map((l) => l.studentId);
      if (
        linkedChildIds.length > 0 &&
        !linkedChildIds.includes(activeStudentId)
      ) {
        const firstChildId = linkedChildIds[0];
        activeStudentIdRef.current = firstChildId;
        setActiveStudentIdState(firstChildId);
        const childRec = data.users.find((u) => u.id === firstChildId);
        if (childRec) {
          setRegionCodeState(childRec.regionCode);
        }
      }
    }
  }, [data, sessionActor, activeStudentId]);

  const setActiveRole = useCallback(
    async (role: UserRole) => {
      setActiveRoleState(role);
      const currentActor = sessionActorRef.current;
      const inDemoMode = !currentActor || currentActor.isDemo;
      if (inDemoMode) {
        const currentStudentId = activeStudentIdRef.current;
        const targetDemoUid =
          role === "teacher"
            ? "tch_wang"
            : role === "parent"
              ? "par_lin"
              : DEMO_STUDENT_IDS.has(currentStudentId)
                ? currentStudentId
                : "stu_leo";
        if (role === "student" && !DEMO_STUDENT_IDS.has(currentStudentId)) {
          activeStudentIdRef.current = targetDemoUid;
          setActiveStudentIdState(targetDemoUid);
        }
        prevActorKeyRef.current = `${targetDemoUid}:${role}`;
        loggedInUserIdRef.current = targetDemoUid;
        setLoggedInUserIdState(targetDemoUid);
        try {
          const r = await fetch("/api/auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "switch_demo_persona",
              userId: targetDemoUid,
            }),
          });
          if (r.ok) {
            const nextActor: SessionActorInfo = {
              userId: targetDemoUid,
              role,
              regionCode,
              isDemo: true,
            };
            sessionActorRef.current = nextActor;
            setSessionActor(nextActor);
            await refreshData();
          }
        } catch {
          // Ignore network errors during demo persona switch
        }
      }
    },
    [regionCode, refreshData]
  );

  const setActiveStudentId = useCallback(
    (id: string) => {
      activeStudentIdRef.current = id;
      setActiveStudentIdState(id);
      const latestData = dataRef.current ?? data;
      const stu = latestData?.users.find((u) => u.id === id);
      if (stu) {
        setRegionCodeState(stu.regionCode);
        const reg = latestData?.regions.find((r) => r.code === stu.regionCode);
        if (reg) {
          setLocale(reg.primaryLocale);
        }
      }
      // If currently browsing in demo student mode, sync demo cookie sequentially
      const currentActor = sessionActorRef.current;
      if (
        DEMO_STUDENT_IDS.has(id) &&
        DEMO_ALL_USER_IDS.has(loggedInUserIdRef.current) &&
        activeRole === "student" &&
        (!currentActor || currentActor.isDemo)
      ) {
        prevActorKeyRef.current = `${id}:student`;
        loggedInUserIdRef.current = id;
        setLoggedInUserIdState(id);
        void fetch("/api/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "switch_demo_persona", userId: id }),
        })
          .then(async (r) => {
            if (r.ok) {
              const nextActor: SessionActorInfo = {
                userId: id,
                role: "student",
                regionCode: stu?.regionCode ?? regionCode,
                isDemo: true,
              };
              sessionActorRef.current = nextActor;
              setSessionActor(nextActor);
              await refreshData();
            }
          })
          .catch(() => undefined);
      }
    },
    [data, activeRole, regionCode, setLocale, refreshData]
  );

  const signOut = useCallback(async () => {
    try {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
    } catch {
      // Ignore network errors on logout
    }
    let demoRestored = false;
    try {
      const demoRes = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "switch_demo_persona",
          userId: "stu_leo",
        }),
      });
      demoRestored = demoRes.ok;
    } catch {
      // Ignore network errors on demo persona restore
    }
    const fallbackActor: SessionActorInfo | null = demoRestored
      ? {
          userId: "stu_leo",
          role: "student",
          regionCode: "CN",
          isDemo: true,
        }
      : null;
    prevActorKeyRef.current = demoRestored ? "stu_leo:student" : null;
    sessionActorRef.current = fallbackActor;
    loggedInUserIdRef.current = "stu_leo";
    activeStudentIdRef.current = "stu_leo";
    setSessionActor(fallbackActor);
    setLoggedInUserIdState("stu_leo");
    setActiveStudentIdState("stu_leo");
    setActiveRoleState("student");
    setRegionCodeState("CN");
    await refreshData();
  }, [refreshData]);

  const resetDemoData = useCallback(async () => {
    setLoading(true);
    try {
      await fetch("/api/bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_demo" }),
      });
      await refreshData();
    } finally {
      setLoading(false);
    }
  }, [refreshData]);

  const activeRegion = useMemo(
    () => data?.regions.find((r) => r.code === regionCode),
    [data, regionCode]
  );

  const activeStudent = useMemo(
    () => data?.users.find((u) => u.id === activeStudentId),
    [data, activeStudentId]
  );

  const pick = useCallback(
    (copy: UiCopy): string => uiPick(locale, copy),
    [locale]
  );

  const localize = useCallback(
    (text: LocalizedText | undefined): string => {
      return localizeText(text, locale, bilingual, regionCode);
    },
    [locale, bilingual, regionCode]
  );

  const localizePlain = useCallback(
    (text: LocalizedText | undefined): string => {
      return localizeText(text, locale, false, regionCode);
    },
    [locale, regionCode]
  );

  const userName = useCallback(
    (u: { id: string; displayName: string }) => localizeUserName(u, locale),
    [locale]
  );

  const userTrack = useCallback(
    (u: {
      id: string;
      schoolTrack: string | null;
      regionCode: RegionCode;
      currentGrade: number | null;
    }) => localizeUserTrack(u, locale),
    [locale]
  );

  const regionName = useCallback(
    (code: RegionCode) => getRegionDisplayName(code, locale),
    [locale]
  );

  const regionProfile = useCallback(
    (reg: RegionMetadata) =>
      getLocalizedRegionProfile(reg, locale, toTraditionalChinese),
    [locale]
  );

  const regionMap = useMemo(() => {
    const m = new Map<RegionCode, RegionMetadata>();
    for (const r of data?.regions ?? []) {
      m.set(r.code, r);
    }
    return m;
  }, [data]);

  const topicMap = useMemo(() => {
    const m = new Map<string, TopicSeedDefinition>();
    for (const t of data?.topics ?? []) {
      m.set(t.id, t);
    }
    return m;
  }, [data]);

  const gradeLabel = useCallback(
    (grade: number | null | undefined, overrideRegion?: RegionCode) => {
      const reg = regionMap.get(overrideRegion ?? regionCode);
      return getLocalizedGradeLabel(reg, grade, locale, toTraditionalChinese);
    },
    [regionMap, regionCode, locale]
  );

  const alignmentMap = useMemo(() => {
    const m = new Map<string, RegionalAlignmentRecord>();
    for (const a of data?.alignments ?? []) {
      m.set(`${a.topicId}::${a.regionCode}`, a);
    }
    return m;
  }, [data]);

  const getAlignment = useCallback(
    (topicId: string, overrideRegion?: RegionCode) => {
      const targetRegion = overrideRegion ?? regionCode;
      const raw = alignmentMap.get(`${topicId}::${targetRegion}`);
      if (!raw) return undefined;
      return localizeAlignment(
        raw,
        topicMap.get(topicId),
        regionMap.get(targetRegion),
        locale
      );
    },
    [alignmentMap, regionCode, topicMap, regionMap, locale]
  );

  const stateMap = useMemo(() => {
    const m = new Map<string, StudentTopicStateRecord>();
    for (const st of data?.studentStates ?? []) {
      m.set(`${st.studentId}::${st.topicId}`, st);
    }
    return m;
  }, [data]);

  const getStudentTopicState = useCallback(
    (topicId: string, studentId?: string) => {
      return stateMap.get(`${studentId ?? activeStudentId}::${topicId}`);
    },
    [stateMap, activeStudentId]
  );

  const value: PlatformContextValue = {
    data,
    loading,
    locale,
    setLocale,
    regionCode,
    setRegionCode,
    bilingual,
    setBilingual,
    activeRole,
    setActiveRole,
    activeStudentId,
    setActiveStudentId,
    loggedInUserId,
    setLoggedInUserId,
    sessionActor,
    signOut,
    activeRegion,
    activeStudent,
    refreshData,
    resetDemoData,
    pick,
    localize,
    localizePlain,
    userName,
    userTrack,
    regionName,
    regionProfile,
    gradeLabel,
    getAlignment,
    getStudentTopicState,
  };

  return (
    <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>
  );
}

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw new Error("usePlatform must be used inside PlatformProvider");
  }
  return ctx;
}
