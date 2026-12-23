import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { hasLivePlan } from "../has-live-plan";
import { type TeamsJob, type WritingPayer } from "../jobs";
import { claimFreeCourse } from "./claim-free-course";
import { type NotHeld, holdCourse, holdLessons } from "./hold-writing";

type Asked = {
  now?: Date;
  payer: WritingPayer;
  /** Whose account the work hangs from until it's done, never who pays. */
  userId: string;
};

export type WritingRefusal = NotHeld | { status: "freeUsed" };

function owe(tx: TransactionClient, { input, userId }: { input: TeamsJob; userId: string }) {
  return oweFollowUps({ db: tx, followUps: [{ input, kind: "teams" }], userId });
}

/** A company with a plan pays. Without one somebody is alone, and their one free course is what's left. */
export async function findPayer(
  tx: TransactionClient,
  { now, organizationId }: { now?: Date; organizationId: string },
): Promise<WritingPayer> {
  const kind = (await hasLivePlan(organizationId, { db: tx, now })) ? "company" : "free";
  return { kind, organizationId };
}

/**
 * Has lessons written, in the write that asks for them. Its payer is the caller's to name: it's never worked
 * out from who owns a lesson or who opens it. Every lesson is held for or none is, and one that's written or
 * being written is left out.
 *
 * The caller has checked that this payer may have them written: that they're its own, or Zoonk's.
 */
export async function requestWriting(
  tx: TransactionClient,
  { lessons, now = new Date(), payer, userId }: Asked & { lessons: readonly string[] },
): Promise<WritingRefusal | { lessonIds: string[]; status: "owed" }> {
  const states = await getLessonGenerationStates(lessons, tx);

  const lessonIds = [...states].flatMap(([id, state]) =>
    state.status === "notStarted" || state.status === "failed" ? [id] : [],
  );

  if (lessonIds.length === 0) {
    return { lessonIds, status: "owed" };
  }

  const requestId = randomUUID();
  const held = await holdLessons(tx, { lessonIds, now, payer, requestId });

  if (held.status !== "held") {
    return held;
  }

  await owe(tx, { input: { job: "writeLessons", lessons: held.lessons, requestId }, userId });
  return { lessonIds, status: "owed" };
}

/**
 * Has a whole course written: its lessons named, then each one. Nobody can say yes to what isn't there, so a
 * course for Teams is never written one lesson ahead of whoever takes it.
 */
export async function requestCourseWriting(
  tx: TransactionClient,
  { courseId, now = new Date(), payer, userId }: Asked & { courseId: string },
): Promise<WritingRefusal | { status: "owed" }> {
  if (payer.kind === "free" && !(await claimFreeCourse(tx, { ...payer, userId }))) {
    return { status: "freeUsed" };
  }

  const requestId = randomUUID();
  const held = await holdCourse(tx, { now, payer, requestId });

  if (held.status !== "held") {
    return held;
  }

  await owe(tx, {
    input: { courseId, holdId: held.holdId, job: "writeCourse", payer, requestId },
    userId,
  });

  return { status: "owed" };
}
