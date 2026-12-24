import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { prisma } from "@zoonk/db";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { pullLessonForFix } from "../quality/pull-lesson-for-fix";
import {
  type LessonRegenerationFilter,
  MAX_LESSONS_PER_REGENERATION,
  getLessonRegenerationWhere,
} from "./regeneration-filter";

export type LessonRegenerationResult =
  | { lessonIds: string[]; status: "pulled" }
  | StaffWriteHold
  | { status: "forbidden" | "invalid" | "unauthorized" };

/**
 * Requires an explicit filter and a staff passkey approval of it; the caller must start a writing
 * run for each returned lesson.
 */
export async function pullLessonsForRegeneration({
  approval,
  ...filter
}: LessonRegenerationFilter & { approval?: PasskeyAssertion }): Promise<LessonRegenerationResult> {
  if (!(filter.model || filter.promptVersion)) {
    return { status: "invalid" };
  }

  const gate = await approveStaffWrite({
    approval,
    write: {
      kind: "regenerateLessons",
      model: filter.model ?? null,
      promptVersion: filter.promptVersion ?? null,
    },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const lessons = await prisma.orm.public.Lesson.where(getLessonRegenerationWhere(filter))
    .orderBy((row) => row.updatedAt.asc())
    .limit(MAX_LESSONS_PER_REGENERATION)
    .select("id")
    .all();

  const pulled = await Promise.all(
    lessons.map(async (lesson) => ((await pullLessonForFix(lesson.id)) ? [lesson.id] : [])),
  );

  return { lessonIds: pulled.flat(), status: "pulled" };
}
