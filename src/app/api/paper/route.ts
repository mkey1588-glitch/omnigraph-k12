import { NextResponse } from "next/server";
import { db } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { customSchoolQuestions, irtItemStats } from "@/db/schema";
import type { DifficultyTier, LocaleCode, RegionCode, SubjectId } from "@/types/taxonomy";
import { buildSmartExamPapers } from "@/lib/engines/smart-capture-and-paper";
import {
  extractCreatorUserId,
  parseSessionFromRequest,
} from "@/lib/auth/session";

export async function POST(req: Request) {
  try {
    await ensureSeeded(false);
    const session = parseSessionFromRequest(req);
    const sessionRole = session?.role as string | undefined;
    if (
      !session ||
      (sessionRole !== "teacher" &&
        sessionRole !== "parent" &&
        sessionRole !== "admin")
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: "Authentication required: Smart Exam Builder requires a teacher or parent session.",
        },
        { status: 403 }
      );
    }

    const body = await req.json();

    const regionCode = ((body.regionCode as RegionCode) || "CN") as RegionCode;
    const locale = (body.locale as LocaleCode | undefined) ?? undefined;
    const subjectId = ((body.subjectId as SubjectId) || "math") as SubjectId;
    const topicIds = Array.isArray(body.topicIds) ? (body.topicIds as string[]) : [];
    const rawCount = Number(body.totalItems ?? body.count);
    const totalItems = Number.isFinite(rawCount)
      ? Math.max(3, Math.min(25, Math.floor(rawCount)))
      : 10;
    const includeCustom = Boolean(body.includeCustom ?? true);
    const paperTitle = String(body.paperTitle ?? "");
    const paperSeed = String(body.paperSeed ?? `paper_${Date.now()}`);

    const rawBasic = Number(body.ratio?.basicPct);
    const rawStandard = Number(body.ratio?.standardPct);
    const rawChallenge = Number(body.ratio?.challengePct);
    const ratio = {
      basicPct: Number.isFinite(rawBasic)
        ? Math.max(0, Math.min(100, rawBasic))
        : 30,
      standardPct: Number.isFinite(rawStandard)
        ? Math.max(0, Math.min(100, rawStandard))
        : 50,
      challengePct: Number.isFinite(rawChallenge)
        ? Math.max(0, Math.min(100, rawChallenge))
        : 20,
    };

    const [allIrt, allCustom] = await Promise.all([
      db.select().from(irtItemStats),
      includeCustom ? db.select().from(customSchoolQuestions) : Promise.resolve([]),
    ]);

    const scopedCustom = allCustom.filter((cq) => {
      if (cq.id === "csq_ohm_bridge_1") return true;
      const ownerId = extractCreatorUserId(cq.createdBy);
      if (session.demo) return ownerId === "tch_wang";
      return ownerId === session.uid;
    });

    const irtBetaByTemplate: Record<string, number> = {};
    for (const row of allIrt) {
      irtBetaByTemplate[row.templateId] = row.calibratedBeta;
    }

    const bundle = buildSmartExamPapers({
      paperTitle,
      regionCode,
      locale,
      subjectId,
      topicIds,
      totalItems,
      ratio,
      paperSeed,
      irtBetaByTemplate,
      customQuestions: scopedCustom.map((cq) => ({
        id: cq.id,
        topicId: cq.topicId,
        difficulty: (cq.difficulty as DifficultyTier) || "standard",
        promptZh: cq.promptZh,
        promptEn: cq.promptEn,
        latexFormula: cq.latexFormula,
        choicesJson: cq.choicesJson,
        answer: cq.answer,
        explanationZh: cq.explanationZh,
      })),
    });

    return NextResponse.json({
      ok: true,
      bundle,
    });
  } catch (error) {
    console.error("Smart Paper Builder API error:", error);
    return NextResponse.json(
      { ok: false, error: "Internal paper builder error." },
      { status: 500 }
    );
  }
}
