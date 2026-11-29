import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { privacyAuditLogs, users } from "@/db/schema";
import {
  generateSocraticTutorReply,
  type SocraticTutorRequest,
} from "@/lib/engines/socratic-tutor";
import { sanitizeForExternalAi } from "@/lib/engines/privacy-shield";
import { authorizeStudentAccess } from "@/lib/auth/session";
import { c, uiPick } from "@/lib/i18n";

function chunkReplyForStream(text: string): string[] {
  const tokens = text.match(/(\s+|\S+)/g) ?? [text];
  const chunks: string[] = [];
  let buf = "";
  for (const tk of tokens) {
    buf += tk;
    if (buf.length >= 16) {
      chunks.push(buf);
      buf = "";
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

export async function POST(req: Request) {
  try {
    await ensureSeeded(false);
    const body = (await req.json()) as SocraticTutorRequest & {
      studentId?: string;
      stream?: boolean;
    };

    const locale = body.locale ?? "zh-CN";
    const regionCode = body.regionCode || "CN";
    const studentId = body.studentId || "stu_leo";
    const access = await authorizeStudentAccess(req, studentId);
    if (!access.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: uiPick(
            locale,
            c(
              "无权访问该学生的 AI 导师会话。",
              "Forbidden: unauthorized student tutor session.",
              "この生徒のAIチューターセッションにアクセスする権限がありません。",
              "해당 학생의 AI 튜터 세션에 접근할 권한이 없습니다.",
              "Tiada kebenaran untuk mengakses sesi tutor AI pelajar ini."
            )
          ),
        },
        { status: 403 }
      );
    }

    const userRows = await db.select().from(users).where(eq(users.id, studentId));
    const displayName = userRows[0]?.displayName;

    const redactedTypeSet = new Set<string>();
    let latestPreview = "";
    let anonToken = "";
    let regulation = "";

    const scrub = (raw: string | undefined): string => {
      if (!raw) return "";
      const res = sanitizeForExternalAi({
        rawText: raw,
        userId: studentId,
        displayName,
        regionCode,
      });
      for (const t of res.redactedTypes) redactedTypeSet.add(t);
      latestPreview = res.sanitizedText.slice(0, 140);
      anonToken = res.anonToken;
      regulation = res.regulation;
      return res.sanitizedText;
    };

    const sanitizedMessages = (body.messages ?? []).map((msg) => ({
      role: msg.role === "assistant" ? ("assistant" as const) : ("user" as const),
      content: scrub(String(msg.content ?? "")),
    }));

    const sanitizedWrongAnswer = body.studentWrongAnswer
      ? scrub(String(body.studentWrongAnswer))
      : undefined;

    const sanitizedQuestion = body.question
      ? {
          ...body.question,
          promptZh: scrub(body.question.promptZh),
          promptEn: scrub(body.question.promptEn),
          promptZhTw: body.question.promptZhTw
            ? scrub(body.question.promptZhTw)
            : undefined,
        }
      : undefined;

    const latestRedacted = Array.from(redactedTypeSet);

    if (anonToken) {
      await db.insert(privacyAuditLogs).values({
        id: `pal_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        timestamp: new Date().toISOString(),
        actorAnonToken: anonToken,
        regionCode,
        regulation,
        endpoint: "/api/tutor",
        redactedFieldsJson:
          latestRedacted.length > 0 ? latestRedacted : ["NO_RAW_PII_DETECTED"],
        payloadPreview: latestPreview || "[Empty prompt]",
      });
    }

    const response = await generateSocraticTutorReply({
      ...body,
      regionCode,
      locale,
      question: sanitizedQuestion,
      studentWrongAnswer: sanitizedWrongAnswer,
      messages: sanitizedMessages,
    });

    const privacyShield = {
      anonToken,
      regulation,
      redactedTypes: latestRedacted,
    };

    if (body.stream) {
      const encoder = new TextEncoder();
      const chunks = chunkReplyForStream(response.reply);
      let cancelled = false;
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const sendEvent = (event: string, data: unknown) => {
            if (cancelled) return;
            try {
              controller.enqueue(
                encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
              );
            } catch {
              cancelled = true;
            }
          };

          sendEvent("meta", {
            provider: response.provider,
            groundedStandardCode: response.groundedStandardCode,
            referencedPrerequisites: response.referencedPrerequisites,
            stepDiagnosis: response.stepDiagnosis ?? null,
            privacyShield,
          });

          for (const part of chunks) {
            if (cancelled) break;
            sendEvent("delta", { text: part });
            await new Promise((r) => setTimeout(r, 12));
          }

          if (!cancelled) {
            sendEvent("done", { ok: true });
            try {
              controller.close();
            } catch {
              // Ignore if already closed
            }
          }
        },
        cancel() {
          cancelled = true;
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    return NextResponse.json({
      ok: true,
      ...response,
      privacyShield,
    });
  } catch (error) {
    console.error("Socratic Tutor API error:", error);
    return NextResponse.json(
      { ok: false, error: "Internal tutor service error." },
      { status: 500 }
    );
  }
}
