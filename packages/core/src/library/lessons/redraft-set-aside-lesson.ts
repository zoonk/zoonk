import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type Filter, type TransactionClient, db, matching, tables } from "@zoonk/db";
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
function setAsideShared(lessonId: string) {
  return {
    NOT: { identityKey: { like: `${ALPHABET_IDENTITY_PREFIX}%` } },
    id: lessonId,
    ownerId: { isNull: true },
    setAsideAt: { isNotNull: true },
  } satisfies Filter<"lessons">;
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

  const lesson = await db.query.lessons.findFirst({
    columns: { id: true },
    where: setAsideShared(lessonId),
  });

  return lesson ? { status: "approved" } : { status: "notFound" };
}

const TO_WRITE = {
  contentRunId: null,
  contentStatus: "pending",
  heldBackDrafts: [],
  setAsideAt: null,
} as const;

/** A company's own, which it asks to have written again and pays for. Answers which of them were set aside. */
export async function openSetAsideOf(
  tx: TransactionClient,
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<string[]> {
  const setAside = {
    contentStatus: "failed",
    id: { in: [...lessonIds] },
    organizationId,
    setAsideAt: { isNotNull: true },
  } satisfies Filter<"lessons">;

  const found = await tx.query.lessons.findMany({ columns: { id: true }, where: setAside });
  const ids = found.map(({ id }) => id);

  if (ids.length > 0) {
    await markReadingPlansChanged(tx, { lessonIds: ids });
    await tx.update(tables.lessons).set(TO_WRITE).where(matching.lessons(setAside));
  }

  return ids;
}

/**
 * Internal workflow bridge for a run a staff approval started: the lesson leaves the set-aside state
 * with no held-back drafts, and plans that moved on without it may plan it again. A lesson no longer
 * set aside is left as it is, so a step run again changes nothing.
 */
export async function releaseSetAsideLesson(lessonId: string): Promise<void> {
  const released = await db.transaction(async (tx) => {
    const current = await tx.query.lessons.findFirst({
      columns: { id: true },
      where: setAsideShared(lessonId),
    });

    if (!current) {
      return false;
    }

    await markReadingPlansChanged(tx, { lessonIds: [lessonId] });

    const { rowCount } = await tx
      .update(tables.lessons)
      .set(TO_WRITE)
      .where(matching.lessons(setAsideShared(lessonId)));

    return Boolean(rowCount);
  });

  if (released) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  }
}
