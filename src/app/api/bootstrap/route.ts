import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ensureSeeded, resetDemoSandboxOnly } from "@/db/seed";
import { REGIONS_DATA, SUBJECTS_DATA } from "@/data/regions-and-subjects";
import {
  ALL_CANONICAL_TOPICS,
  ALL_REGIONAL_ALIGNMENTS,
} from "@/data/canonical-graph";
import { buildScopedWorkspacePayload } from "@/lib/workspace-query";
import { checkRateLimit, getClientIp } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

function verifyAdminResetToken(
  configured: string | undefined,
  provided: string | undefined
): boolean {
  if (!configured || !provided) return false;
  const a = Buffer.from(configured, "utf8");
  const b = Buffer.from(provided, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  try {
    const workspace = await buildScopedWorkspacePayload(req);
    return NextResponse.json({
      ok: true,
      regions: REGIONS_DATA,
      subjects: SUBJECTS_DATA,
      topics: ALL_CANONICAL_TOPICS,
      alignments: ALL_REGIONAL_ALIGNMENTS,
      ...workspace,
    });
  } catch (error) {
    console.error("Bootstrap API error:", error);
    return NextResponse.json(
      { ok: false, error: "Internal bootstrap error." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { action?: string };

    if (body.action === "reset_demo") {
      if (process.env.DISABLE_PUBLIC_DEMO_RESET === "true") {
        const configuredToken = process.env.ADMIN_RESET_TOKEN?.trim();
        const providedToken = req.headers.get("x-admin-reset-token")?.trim();
        if (!verifyAdminResetToken(configuredToken, providedToken)) {
          return NextResponse.json(
            { ok: false, error: "Public demo reset is disabled in this environment." },
            { status: 403 }
          );
        }
      }
      const rl = checkRateLimit(`reset_demo:${getClientIp(req)}`, 5, 60_000);
      if (!rl.allowed) {
        return NextResponse.json(
          { ok: false, error: "Too many demo reset requests. Please try again shortly." },
          { status: 429 }
        );
      }

      // Sandbox-protected reset: resets ONLY the 9 built-in demo personas, preserving real user accounts!
      await resetDemoSandboxOnly();
      return NextResponse.json({
        ok: true,
        scope: "demo_sandbox_only",
        message: "Demo sandbox personas reset cleanly (registered accounts preserved)",
      });
    }

    if (body.action === "admin_full_reseed") {
      const configuredToken = process.env.ADMIN_RESET_TOKEN?.trim();
      const providedToken = req.headers.get("x-admin-reset-token")?.trim();
      if (!verifyAdminResetToken(configuredToken, providedToken)) {
        return NextResponse.json(
          { ok: false, error: "Forbidden: valid x-admin-reset-token required" },
          { status: 403 }
        );
      }
      await ensureSeeded(true);
      return NextResponse.json({ ok: true, scope: "full_database" });
    }

    return NextResponse.json(
      { ok: false, error: "Unknown action" },
      { status: 400 }
    );
  } catch (error) {
    console.error("Bootstrap POST error:", error);
    return NextResponse.json(
      { ok: false, error: "Internal reset service error." },
      { status: 500 }
    );
  }
}
