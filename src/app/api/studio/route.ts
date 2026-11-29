import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { customSchoolEdges, customSchoolQuestions, users } from "@/db/schema";
import type { LocaleCode } from "@/types/taxonomy";
import { CANONICAL_EDGES } from "@/data/canonical-graph";
import { c, uiPick } from "@/lib/i18n";
import { validateCustomEdgeAcyclic } from "@/lib/engines/irt-engine";
import {
  authorizeEducatorMutation,
  extractCreatorUserId,
} from "@/lib/auth/session";

export async function POST(req: Request) {
  try {
    await ensureSeeded(false);
    const body = await req.json();
    const action = String(body.action ?? "");
    const locale: LocaleCode = (body.locale as LocaleCode) || "zh-CN";

    const access = authorizeEducatorMutation(req);
    if (!access.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: uiPick(
            locale,
            c(
              "需要有效的教师登录会话方可修改校本图谱与题库。",
              "A valid authenticated teacher session is required to modify school graph assets.",
              "校内グラフや問題バンクを変更するには有効な教員セッションが必要です。",
              "교내 그래프 및 문제 은행을 수정하려면 유효한 교사 로그인 세션이 필요합니다.",
              "Sesi log masuk guru yang sah diperlukan untuk mengubah suai aset graf sekolah."
            )
          ),
        },
        { status: 403 }
      );
    }

    const teacherRows = await db
      .select()
      .from(users)
      .where(eq(users.id, access.actorId));
    const stampedCreatedBy = teacherRows[0]
      ? `${access.actorId}::${teacherRows[0].displayName}`
      : access.actorId;

    // 1. Add Custom School Prerequisite Edge (Protected by Live DAG Cycle Guard & Tenant Scope!)
    if (action === "add_edge") {
      const topicId = String(body.topicId ?? "");
      const prerequisiteId = String(body.prerequisiteId ?? "");
      const relationType = ["hard", "soft", "cross_subject"].includes(
        String(body.relationType)
      )
        ? String(body.relationType)
        : "hard";
      const reasonZh =
        String(body.reasonZh ?? "").trim().slice(0, 300) ||
        "校本教研自定义先修依赖";
      const reasonEn =
        String(body.reasonEn ?? "").trim().slice(0, 300) ||
        "Custom school prerequisite";

      if (!topicId || !prerequisiteId) {
        return NextResponse.json(
          {
            ok: false,
            error: uiPick(
              locale,
              c(
                "请选择目标节点与上游先修节点。",
                "Please select both the target topic and its upstream prerequisite.",
                "対象ノードと前提ノードの両方を選択してください。",
                "대상 노드와 상위 선수 노드를 모두 선택해 주세요.",
                "Sila pilih kedua-dua topik sasaran dan prasyarat huluan."
              )
            ),
          },
          { status: 400 }
        );
      }

      const existingCustom = await db.select().from(customSchoolEdges);
      const scopedCustom = existingCustom.filter((e) => {
        const ownerId = extractCreatorUserId(e.createdBy);
        if (access.isDemo) {
          return ownerId === access.actorId || ownerId === "tch_wang";
        }
        return ownerId === access.actorId;
      });
      const combinedEdges = [
        ...CANONICAL_EDGES.map((e) => ({
          topicId: e.topicId,
          prerequisiteId: e.prerequisiteId,
        })),
        ...scopedCustom.map((e) => ({
          topicId: e.topicId,
          prerequisiteId: e.prerequisiteId,
        })),
      ];

      const check = validateCustomEdgeAcyclic(
        combinedEdges,
        {
          topicId,
          prerequisiteId,
        },
        locale
      );

      if (!check.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: check.reason ?? check.reasonZh,
            cyclePath: check.cyclePath,
          },
          { status: 422 }
        );
      }

      const newId = `cse_${Date.now().toString(36)}_${crypto
        .randomBytes(2)
        .toString("hex")}`;
      await db.insert(customSchoolEdges).values({
        id: newId,
        topicId,
        prerequisiteId,
        relationType,
        reasonZh,
        reasonEn,
        createdBy: stampedCreatedBy,
        createdAt: new Date().toISOString(),
      });

      return NextResponse.json({
        ok: true,
        id: newId,
      });
    }

    // 2. Delete Custom School Edge (Strict Ownership Verification)
    if (action === "delete_edge") {
      const id = String(body.id ?? body.edgeId ?? "");
      const existing = await db
        .select()
        .from(customSchoolEdges)
        .where(eq(customSchoolEdges.id, id));
      if (!existing[0]) {
        return NextResponse.json(
          { ok: false, error: "Custom edge not found." },
          { status: 404 }
        );
      }
      const ownerId = extractCreatorUserId(existing[0].createdBy);
      if (ownerId !== access.actorId) {
        return NextResponse.json(
          { ok: false, error: "Forbidden: cannot delete another teacher's custom edge." },
          { status: 403 }
        );
      }
      await db.delete(customSchoolEdges).where(eq(customSchoolEdges.id, id));
      return NextResponse.json({ ok: true });
    }

    // 3. Author Custom KaTeX School Question
    if (action === "add_custom_question") {
      const topicId = String(body.topicId ?? "");
      const difficulty = ["basic", "standard", "challenge"].includes(
        String(body.difficulty)
      )
        ? String(body.difficulty)
        : "standard";
      const promptZh = String(body.promptZh ?? "").trim().slice(0, 1200);
      const promptEn =
        String(body.promptEn ?? "").trim().slice(0, 1200) || promptZh;
      const latexFormula =
        String(body.latexFormula ?? "").trim().slice(0, 600) || null;
      const choicesJson = Array.isArray(body.choicesJson)
        ? (body.choicesJson as string[])
            .map((s) => String(s).trim().slice(0, 300))
            .filter(Boolean)
        : [];
      const rawAns = String(body.answer ?? "A").trim();
      const answer =
        choicesJson.length === 4 && /^[abcd]$/i.test(rawAns)
          ? rawAns.toUpperCase()
          : rawAns;
      const explanationZh =
        String(body.explanationZh ?? "").trim().slice(0, 1500) ||
        "Apply the canonical formula step by step.";

      if (!topicId || (!promptZh && !promptEn)) {
        return NextResponse.json(
          {
            ok: false,
            error: uiPick(
              locale,
              c(
                "请填写题目挂靠的微技能节点与题干内容。",
                "Please select a micro-topic and enter the question stem.",
                "対象単元と問題文を入力してください。",
                "대상 마이크로 스킬 노드와 문제 지문을 입력해 주세요.",
                "Sila pilih topik mikro dan masukkan pernyataan soalan."
              )
            ),
          },
          { status: 400 }
        );
      }

      const newId = `csq_${Date.now().toString(36)}_${crypto
        .randomBytes(2)
        .toString("hex")}`;
      await db.insert(customSchoolQuestions).values({
        id: newId,
        topicId,
        difficulty,
        promptZh,
        promptEn,
        latexFormula,
        choicesJson,
        answer,
        explanationZh,
        createdBy: stampedCreatedBy,
        createdAt: new Date().toISOString(),
      });

      return NextResponse.json({
        ok: true,
        id: newId,
      });
    }

    // 4. Delete Custom School Question (Strict Ownership Verification)
    if (action === "delete_custom_question") {
      const id = String(body.id ?? body.questionId ?? "");
      const existing = await db
        .select()
        .from(customSchoolQuestions)
        .where(eq(customSchoolQuestions.id, id));
      if (!existing[0]) {
        return NextResponse.json(
          { ok: false, error: "Custom question not found." },
          { status: 404 }
        );
      }
      const ownerId = extractCreatorUserId(existing[0].createdBy);
      if (ownerId !== access.actorId) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: cannot delete another teacher's custom question.",
          },
          { status: 403 }
        );
      }
      await db
        .delete(customSchoolQuestions)
        .where(eq(customSchoolQuestions.id, id));
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported studio action." },
      { status: 400 }
    );
  } catch (error) {
    console.error("School Studio API error:", error);
    return NextResponse.json(
      { ok: false, error: "Internal studio service error." },
      { status: 500 }
    );
  }
}
