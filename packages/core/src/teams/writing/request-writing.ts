import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { hasLivePlan } from "../has-live-plan";
import { type TeamsJob, type WritingPayer } from "../jobs";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";
import { claimFreeCourse, findFreeCourseId } from "./claim-free-course";
import { type NotHeld, holdCourse, holdLessons } from "./hold-writing";

const FREE_REWRITES = 2;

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
  { now, organizationId, trainingId }: { now?: Date; organizationId: string; trainingId: string },
): Promise<WritingPayer> {
  return (await hasLivePlan(organizationId, { db: tx, now }))
    ? { kind: "company", organizationId }
    : { kind: "free", organizationId, trainingId };
}

/** A company pays for its own lessons and Zoonk's, and a free course for the ones in it. */
async function areTheirs(
  tx: TransactionClient,
  {
    freeCourseId,
    lessons,
    payer,
  }: { freeCourseId: string | null; lessons: readonly string[]; payer: WritingPayer },
): Promise<boolean> {
  if (payer.kind === "zoonk") {
    return true;
  }

  const lessonIds = [...new Set(lessons)];

  const found = await tx.lesson.count({
    where: {
      id: { in: lessonIds },
      ownerId: null,
      ...(freeCourseId
        ? { homeChapter: { homeCourseId: freeCourseId }, organizationId: payer.organizationId }
        : { OR: [{ organizationId: payer.organizationId }, { organizationId: null }] }),
    },
  });

  return found === lessonIds.length;
}

/** A lesson of the free course can be written over twice, to add what it left out. After that it takes a plan. */
async function mayRewriteFree(
  tx: TransactionClient,
  lessonIds: readonly string[],
): Promise<boolean> {
  const { _max } = await tx.step.aggregate({
    _max: { version: true },
    where: { lessonId: { in: [...lessonIds] } },
  });

  return (_max.version ?? 0) <= FREE_REWRITES;
}

/**
 * Has lessons written, in the write that asks for them. Its payer is the caller's to name: it's never worked
 * out from who owns a lesson or who opens it. Every lesson is held for or none is, and one that's written or
 * being written is left out. `notFound` is a lesson this payer has nothing to do with.
 */
export async function requestWriting(
  tx: TransactionClient,
  {
    again = false,
    courseId = null,
    lessons,
    now = new Date(),
    payer,
    userId,
  }: Asked & {
    /** Writes over what's there, such as to add a rule. Otherwise a written lesson is left out. */
    again?: boolean;
    /** The company's own course they're in, to read it against its documents afterwards. */
    courseId?: string | null;
    lessons: readonly string[];
  },
): Promise<WritingRefusal | { lessonIds: string[]; status: "owed" } | { status: "notFound" }> {
  const freeCourseId = payer.kind === "free" ? await findFreeCourseId(tx, payer) : null;

  if (payer.kind === "free" && !freeCourseId) {
    return { status: "freeUsed" };
  }

  if (!(await areTheirs(tx, { freeCourseId, lessons, payer }))) {
    return { status: "notFound" };
  }

  const states = await getLessonGenerationStates(lessons, tx);

  const wanted = new Set(again ? ["ready"] : ["failed", "notStarted"]);
  const lessonIds = [...states].flatMap(([id, { status }]) => (wanted.has(status) ? [id] : []));

  if (lessonIds.length === 0) {
    return { lessonIds, status: "owed" };
  }

  if (again && payer.kind === "free" && !(await mayRewriteFree(tx, lessonIds))) {
    return { status: "freeUsed" };
  }

  const requestId = randomUUID();
  const held = await holdLessons(tx, { lessonIds, now, payer, requestId });

  if (held.status !== "held") {
    return held;
  }

  await owe(tx, {
    input: { again, courseId, job: "writeLessons", lessons: held.lessons, requestId },
    userId,
  });

  return { lessonIds, status: "owed" };
}

/** The payer's own, with its lessons still to name: one that has them is never named again. */
async function isOwnCourse(
  tx: TransactionClient,
  { courseId, payer }: { courseId: string; payer: WritingPayer },
): Promise<boolean> {
  const organization =
    payer.kind === "zoonk" ? { slug: ZOONK_TEAMS_SLUG } : { id: payer.organizationId };

  const count = await tx.course.count({
    where: {
      OR: [{ outlineStatus: null }, { outlineStatus: { not: "completed" } }],
      archivedAt: null,
      id: courseId,
      organization,
      userId: null,
    },
  });

  return count > 0;
}

/**
 * Has a whole course written: its lessons named, then each one. Nobody can say yes to what isn't there, so a
 * course for Teams is never written one lesson ahead of whoever takes it. `notFound` is any but the payer's own.
 */
export async function requestCourseWriting(
  tx: TransactionClient,
  { courseId, now = new Date(), payer, userId }: Asked & { courseId: string },
): Promise<WritingRefusal | { status: "notFound" | "owed" }> {
  if (!(await isOwnCourse(tx, { courseId, payer }))) {
    return { status: "notFound" };
  }

  if (payer.kind === "free" && !(await claimFreeCourse(tx, { ...payer, courseId, userId }))) {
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
