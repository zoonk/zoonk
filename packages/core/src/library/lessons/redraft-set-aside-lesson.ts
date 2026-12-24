import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type Filter, and, likePattern, not, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { markReadingPlansChanged } from "../../learner/_utils/mark-learner-changed";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { ALPHABET_IDENTITY_PREFIX } from "../language/alphabet/alphabet-identity";

export type SetAsideRedraftApproval =
  | { status: "approved" }
  | StaffWriteHold
  | { status: "forbidden" | "notFound" | "unauthorized" };

/** An alphabet lesson has its own writer, which an ordinary writing run doesn't start. */
function setAsideShared(lessonId: string): Filter<"Lesson"> {
  return (lesson) =>
    and(
      lesson.id.eq(lessonId),
      not(lesson.identityKey.like(likePattern.startsWith(ALPHABET_IDENTITY_PREFIX))),
      lesson.ownerId.isNull(),
      lesson.setAsideAt.isNotNull(),
    );
}

/**
 * A staff passkey's approval to write a set-aside shared lesson again, once a fix for what held its
 * drafts back ships. Changes nothing: the caller starts a writing run that releases the lesson
 * (`releaseSetAsideLesson`) as its first step, so a start that fails leaves it set aside to approve
 * again.
 */
export async function approveSetAsideRedraft({
  approval,
  lessonId,
}: {
  approval?: PasskeyAssertion;
  lessonId: string;
}): Promise<SetAsideRedraftApproval> {
  const gate = await approveStaffWrite({
    approval,
    write: { kind: "redraftSetAsideLesson", lessonId },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const lesson = await prisma.orm.public.Lesson.where(setAsideShared(lessonId))
    .select("id")
    .first();

  return lesson ? { status: "approved" } : { status: "notFound" };
}

/**
 * Internal workflow bridge for a run a staff approval started: the lesson leaves the set-aside state
 * with no held-back drafts, and plans that moved on without it may plan it again. A lesson no longer
 * set aside is left as it is, so a step run again changes nothing.
 */
export async function releaseSetAsideLesson(lessonId: string): Promise<void> {
  const released = await prisma.transaction(async (tx) => {
    const current = await tx.orm.public.Lesson.where(setAsideShared(lessonId)).select("id").first();

    if (!current) {
      return false;
    }

    await markReadingPlansChanged(tx, { lessonIds: [lessonId] });

    const count = await tx.orm.public.Lesson.where(setAsideShared(lessonId)).updateAndCount({
      contentRunId: null,
      contentStatus: "pending",
      heldBackDrafts: [],
      setAsideAt: null,
    });

    return count > 0;
  });

  if (released) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  }
}
