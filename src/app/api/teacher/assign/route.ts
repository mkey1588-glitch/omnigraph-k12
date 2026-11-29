import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { ensureSeeded } from "@/db/seed";
import {
  classMemberships,
  classrooms,
  differentiatedAssignments,
} from "@/db/schema";
import {
  authorizeEducatorMutation,
  authorizeStudentAccess,
} from "@/lib/auth/session";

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

      for (const p of packs) {
        if (p.teacherId && p.teacherId !== access.actorId) {
          return NextResponse.json(
            {
              ok: false,
              error: "Forbidden: pack teacherId does not match authenticated educator.",
            },
            { status: 403 }
          );
        }
        const cid = p.classId ?? "cls_global_g9";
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
        const assigned = Array.isArray(p.assignedStudentIds)
          ? p.assignedStudentIds
          : [];
        for (const sid of assigned) {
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
      }

      const nowIso = new Date().toISOString();
      const defaultDue = new Date(Date.now() + 5 * 24 * 3600 * 1000)
        .toISOString()
        .slice(0, 10);

      const createdIds: string[] = [];
      await db.transaction(async (tx) => {
        for (const p of packs) {
          const tier = ["foundational", "standard", "challenge"].includes(p.tier)
            ? p.tier
            : "standard";
          const id = `asg_${tier}_${Date.now().toString(36)}_${crypto
            .randomBytes(2)
            .toString("hex")}`;
          const topics = p.targetTopicIds ?? p.topicIds ?? [];
          createdIds.push(id);
          await tx.insert(differentiatedAssignments).values({
            id,
            classId: p.classId ?? "cls_global_g9",
            teacherId: access.actorId,
            title: String(p.title ?? "").trim().slice(0, 200) || "Assignment Pack",
            tier,
            targetTopicIdsJson: topics,
            assignedStudentIdsJson: p.assignedStudentIds,
            completedStudentIdsJson: [],
            dueDate: p.dueDate ?? defaultDue,
            createdAt: nowIso,
          });
        }
      });

      return NextResponse.json({ ok: true, createdIds });
    }

    if (action === "toggle_complete") {
      const assignmentId = String(body.assignmentId ?? "");
      const studentId = String(body.studentId ?? "");

      const access = await authorizeStudentAccess(req, studentId);
      if (!access.allowed) {
        return NextResponse.json(
          { ok: false, error: access.reason ?? "Forbidden" },
          { status: 403 }
        );
      }

      const rows = await db
        .select()
        .from(differentiatedAssignments)
        .where(eq(differentiatedAssignments.id, assignmentId));

      if (!rows[0]) {
        return NextResponse.json(
          { ok: false, error: "Assignment not found." },
          { status: 404 }
        );
      }

      const asg = rows[0];
      if (!asg.assignedStudentIdsJson.includes(studentId)) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: student is not assigned to this assignment pack.",
          },
          { status: 403 }
        );
      }

      const current = new Set(asg.completedStudentIdsJson);
      if (current.has(studentId)) {
        current.delete(studentId);
      } else {
        current.add(studentId);
      }

      await db
        .update(differentiatedAssignments)
        .set({ completedStudentIdsJson: [...current] })
        .where(eq(differentiatedAssignments.id, assignmentId));

      return NextResponse.json({
        ok: true,
        completedStudentIds: [...current],
      });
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
