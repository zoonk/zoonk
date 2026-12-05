import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { markPlansReadingLesson } from "./_utils/mark-lesson-plans";

export type SetAsideRedraftResult =
  | { status: "released" }
  | StaffWriteHold
  | { status: "forbidden" | "notFound" | "unauthorized" };

/** A shared lesson whose drafts were set aside, or one no run has started, so a failed start can be sent again. */
function redraftable(lessonId: string) {
  return {
    OR: [
      { setAsideAt: { not: null } },
      { contentRunId: null, contentStatus: "pending" as const, setAsideAt: null },
    ],
    id: lessonId,
    ownerId: null,
  };
}

/**
 * Gives a shared lesson whose drafts were set aside another chance, once a fix for what held them
 * back ships: it leaves the set-aside state with no held-back drafts, and plans that moved on
 * without it may plan it again. Requires a staff passkey approval of this lesson; the caller must
 * start its writing run.
 */
export async function releaseSetAsideLesson({
  approval,
  lessonId,
}: {
  approval?: PasskeyAssertion;
  lessonId: string;
}): Promise<SetAsideRedraftResult> {
  const gate = await approveStaffWrite({
    approval,
    write: { kind: "redraftSetAsideLesson", lessonId },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const released = await prisma.$transaction(async (tx) => {
    const current = await tx.lesson.findFirst({
      include: { skills: { select: { skillId: true } } },
      omit: { spec: true, summary: true },
      where: redraftable(lessonId),
    });

    if (!current) {
      return false;
    }

    await markPlansReadingLesson(tx, current);

    const { count } = await tx.lesson.updateMany({
      data: { contentRunId: null, contentStatus: "pending", heldBackDrafts: [], setAsideAt: null },
      where: redraftable(lessonId),
    });

    return count > 0;
  });

  if (!released) {
    return { status: "notFound" };
  }

  revalidateCacheTags([getLibraryLessonCacheTag(lessonId)]);

  return { status: "released" };
}
