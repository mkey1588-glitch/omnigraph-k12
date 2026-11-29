import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { db, runDbTransaction } from "@/db";
import { ensureSeeded } from "@/db/seed";
import {
  classMemberships,
  classrooms,
  differentiatedAssignments,
} from "@/db/schema";
import { ALL_CANONICAL_TOPICS } from "@/data/canonical-graph";
import {
  authorizeEducatorMutation,
  authorizeStudentAccess,
} from "@/lib/auth/session";

const CANONICAL_TOPIC_ID_SET = new Set(ALL_CANONICAL_TOPICS.map((t) => t.id));

export async function POST(req: Request) {
  try {
    await ensureSeeded(false);
    const body = await req.json();
    const action = String(body.action ?? "");

    if (action === "create_packs" || action === "create_tiered_assignments") {
      const access = authorizeEducatorMutation(req);
      if (!access.allowed) {
        return NextResponse.json(
          { ok: false, error: access.reason ?? "Forbidden: teacher session required." },
          { status: 403 }
        );
      }

      const packs = body.packs as Array<{
        classId?: string;
        teacherId?: string;
        title: string;
        tier: "foundational" | "standard" | "challenge";
        targetTopicIds?: string[];
        topicIds?: string[];
        assignedStudentIds: string[];
        dueDate?: string;
      }>;

      if (!Array.isArray(packs) || packs.length === 0 || packs.length > 20) {
        return NextResponse.json(
          { ok: false, error: "Invalid assignment packs array." },
          { status: 400 }
        );
      }

      // Verify EVERY single pack in `packs` against actor ownership & classroom roster (blocks packs[0] smuggling!)
      const requestedClassIds = Array.from(
        new Set(packs.map((p) => p.classId ?? "cls_global_g9"))
      );
      const [classRows, membershipRows] = await Promise.all([
        db
          .select()
          .from(classrooms)
          .where(inArray(classrooms.id, requestedClassIds)),
        db
          .select()
          .from(classMemberships)
          .where(inArray(classMemberships.classId, requestedClassIds)),
      ]);

      const classById = new Map(classRows.map((c) => [c.id, c]));
      const rosterByClass = new Map<string, Set<string>>();
      for (const m of membershipRows) {
        if (!rosterByClass.has(m.classId)) {
          rosterByClass.set(m.classId, new Set());
        }
        rosterByClass.get(m.classId)!.add(m.studentId);
      }

      const nowIso = new Date().toISOString();
      const defaultDue = new Date(Date.now() + 5 * 24 * 3600 * 1000)
        .toISOString()
        .slice(0, 10);

      const validatedPacks: Array<{
        classId: string;
        title: string;
        tier: "foundational" | "standard" | "challenge";
        targetTopicIds: string[];
        assignedStudentIds: string[];
        dueDate: string;
      }> = [];

      for (const p of packs) {
        if (!p || typeof p !== "object") {
          return NextResponse.json(
            { ok: false, error: "Invalid assignment pack object." },
            { status: 400 }
          );
        }
        if (p.teacherId && p.teacherId !== access.actorId) {
          return NextResponse.json(
            {
              ok: false,
              error: "Forbidden: pack teacherId does not match authenticated educator.",
            },
            { status: 403 }
          );
        }
        const cid = String(p.classId || "cls_global_g9").trim();
        const cls = classById.get(cid);
        if (!cls || cls.teacherId !== access.actorId) {
          return NextResponse.json(
            {
              ok: false,
              error: "Forbidden: target classroom does not belong to authenticated educator.",
            },
            { status: 403 }
          );
        }
        const roster = rosterByClass.get(cid) ?? new Set<string>();
        const rawAssigned = Array.isArray(p.assignedStudentIds)
          ? p.assignedStudentIds
          : [];
        const sanitizedAssigned = Array.from(
          new Set(rawAssigned.map((sid) => String(sid).trim()).filter(Boolean))
        );
        for (const sid of sanitizedAssigned) {
          if (!roster.has(sid)) {
            return NextResponse.json(
              {
                ok: false,
                error: `Forbidden: student ${sid} is not enrolled in classroom ${cid}.`,
              },
              { status: 403 }
            );
          }
        }

        const rawTopics = Array.isArray(p.targetTopicIds)
          ? p.targetTopicIds
          : Array.isArray(p.topicIds)
            ? p.topicIds
            : [];
        const sanitizedTopics = Array.from(
          new Set(
            rawTopics
              .map((tid) => String(tid).trim())
              .filter((tid) => CANONICAL_TOPIC_ID_SET.has(tid))
          )
        );
        if (sanitizedTopics.length === 0) {
          return NextResponse.json(
            { ok: false, error: "Each assignment pack requires at least one valid canonical topicId." },
            { status: 400 }
          );
        }

        const tier: "foundational" | "standard" | "challenge" =
          p.tier === "foundational" || p.tier === "standard" || p.tier === "challenge"
            ? p.tier
            : "standard";
        const title = String(p.title ?? "").trim().slice(0, 200) || "Assignment Pack";
        const dueDate =
          typeof p.dueDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(p.dueDate.trim())
            ? p.dueDate.trim().slice(0, 10)
            : defaultDue;

        validatedPacks.push({
          classId: cid,
          title,
          tier,
          targetTopicIds: sanitizedTopics,
          assignedStudentIds: sanitizedAssigned,
          dueDate,
        });
      }

      const createdIds: string[] = [];
      await runDbTransaction(async (tx) => {
        for (const vp of validatedPacks) {
          const id = `asg_${vp.tier}_${Date.now().toString(36)}_${crypto
            .randomBytes(2)
            .toString("hex")}`;
          createdIds.push(id);
          await tx.insert(differentiatedAssignments).values({
            id,
            classId: vp.classId,
            teacherId: access.actorId,
            title: vp.title,
            tier: vp.tier,
            targetTopicIdsJson: vp.targetTopicIds,
            assignedStudentIdsJson: vp.assignedStudentIds,
            completedStudentIdsJson: [],
            dueDate: vp.dueDate,
            createdAt: nowIso,
          });
        }
      });

      return NextResponse.json({ ok: true, createdIds });
    }

    if (action === "toggle_complete") {
      const assignmentId = String(body.assignmentId ?? "").trim();
      const studentId = String(body.studentId ?? "").trim();

      const access = await authorizeStudentAccess(req, studentId);
      if (!access.allowed) {
        return NextResponse.json(
          { ok: false, error: access.reason ?? "Forbidden" },
          { status: access.status ?? 403 }
        );
      }

      const txOutcome = await runDbTransaction(async (tx) => {
        const rows = await tx
          .select()
          .from(differentiatedAssignments)
          .where(eq(differentiatedAssignments.id, assignmentId));

        if (!rows[0]) {
          return {
            status: 404,
            payload: { ok: false, error: "Assignment not found." },
          };
        }

        const asg = rows[0];
        if (!asg.assignedStudentIdsJson.includes(studentId)) {
          return {
            status: 403,
            payload: {
              ok: false,
              error: "Forbidden: student is not assigned to this assignment pack.",
            },
          };
        }

        const current = new Set(asg.completedStudentIdsJson);
        if (current.has(studentId)) {
          current.delete(studentId);
        } else {
          current.add(studentId);
        }

        await tx
          .update(differentiatedAssignments)
          .set({ completedStudentIdsJson: [...current] })
          .where(eq(differentiatedAssignments.id, assignmentId));

        return {
          status: 200,
          payload: {
            ok: true,
            completedStudentIds: [...current],
          },
        };
      });

      return NextResponse.json(txOutcome.payload, { status: txOutcome.status });
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported assignment action." },
      { status: 400 }
    );
  } catch (error) {
    console.error("Teacher assign API error:", error);
    return NextResponse.json(
      { ok: false, error: "Internal assignment service error." },
      { status: 500 }
    );
  }
}
