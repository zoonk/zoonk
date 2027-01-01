import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import {
  type LessonGenerationState,
  getLessonGenerationStates,
} from "../../library/generation/lesson-generation-state";
import { hasLivePlan } from "../has-live-plan";
import { type TeamsJob, type WritingPayer } from "../jobs";
import { dropTired } from "../money/tried-enough";
import { changeBrief } from "../trainings/brief";
import { claimFreeCourse, findFreeCourseId } from "./claim-free-course";
import { findLook, hasNamedEnough, isAtWork, openWork } from "./course-work";
import { type NotHeld, holdCourse, holdLessons } from "./hold-writing";

const MAX_FREE_LESSONS = 12;

type Asked = {
  now?: Date;
  payer: WritingPayer;
  /** Whose account the work hangs from until it's done, never who pays. */
  userId: string;
};

export type WritingRefusal = NotHeld | { status: "freeUsed" };
export type NamingRefusal = { status: "freeUsed" | "namedEnough" | "notFound" };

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
  const lessonIds = [...new Set(lessons)];

  const found = await tx.$count(
    tables.lessons,
    matching.lessons({
      id: { in: [...lessonIds] },
      ownerId: { isNull: true },
      ...(freeCourseId
        ? { homeChapter: { homeCourseId: freeCourseId }, organizationId: payer.organizationId }
        : { OR: [{ organizationId: payer.organizationId }, { organizationId: { isNull: true } }] }),
    }),
  );

  return found === lessonIds.length;
}

/** One of Zoonk's that our checks set aside, which a run would leave as it is. Only our staff opens it again. */
async function listClosed(
  tx: TransactionClient,
  states: ReadonlyMap<string, LessonGenerationState>,
): Promise<ReadonlySet<string>> {
  const setAside = [...states].flatMap(([id, state]) =>
    state.status === "failed" && state.setAside ? [id] : [],
  );

  const ours =
    setAside.length === 0
      ? []
      : await tx.query.lessons.findMany({
          columns: { id: true },
          where: { id: { in: setAside }, organizationId: { isNull: true } },
        });

  return new Set(ours.map(({ id }) => id));
}

/**
 * What a free course can still have written after its first lessons: one that failed, or one with a rule it left
 * out. The count stays with the training, so no way of asking starts it over.
 */
async function takeFreeLessons(
  tx: TransactionClient,
  {
    count,
    organizationId,
    trainingId,
  }: { count: number; organizationId: string; trainingId: string },
): Promise<boolean> {
  const { freeLessons } = await changeBrief(tx, {
    change: (brief) => ({ freeLessons: brief.freeLessons + count }),
    organizationId,
    trainingId,
  });

  return freeLessons <= MAX_FREE_LESSONS;
}

/**
 * In the write that asks for them. The payer is the caller's to name: it's never worked out from who owns a
 * lesson or who opens it. Every lesson is held for or none is, and one that's written or being written is
 * left out. `courseId` is the company's own course they belong to. `notFound` is a lesson this payer has
 * nothing to do with.
 */
export async function requestWriting(
  tx: TransactionClient,
  {
    again = false,
    courseId = null,
    isTest = false,
    lessons,
    now = new Date(),
    payer,
    pointIds,
    started,
    userId,
  }: Asked & {
    again?: boolean;
    courseId?: string | null;
    isTest?: boolean;
    lessons: readonly string[];
    pointIds?: readonly string[];
    started?: boolean;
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

  // Left as "generating" by a run that died: whoever writes it next frees it, and waits for one that's alive.
  const isAbandoned =
    courseId !== null && !(await isAtWork(tx, { courseId, organizationId: payer.organizationId }));

  const wanted = new Set(
    again ? ["ready"] : ["failed", "notStarted", ...(isAbandoned || started ? ["generating"] : [])],
  );

  const closed = await listClosed(tx, states);

  const open = [...states].flatMap(([id, { status }]) =>
    wanted.has(status) && !closed.has(id) ? [id] : [],
  );

  if (open.length === 0) {
    return { lessonIds: open, status: "owed" };
  }

  const { organizationId } = payer;
  const lessonIds = await dropTired(tx, { lessonIds: open, now, organizationId });

  if (lessonIds.length === 0) {
    return { status: "tooMany" };
  }

  if (
    payer.kind === "free" &&
    !(await takeFreeLessons(tx, { ...payer, count: lessonIds.length }))
  ) {
    return { status: "freeUsed" };
  }

  const requestId = randomUUID();
  const held = await holdLessons(tx, { lessonIds, now, payer, requestId, started });

  if (held.status !== "held") {
    return held;
  }

  if (courseId) {
    const kind = isTest ? "test" : "lessons";
    await openWork(tx, { by: requestId, courseId, kind, organizationId, pointIds });
  }

  await owe(tx, {
    input: { again, courseId, isTest, job: "writeLessons", lessons: held.lessons, requestId },
    userId,
  });

  return { lessonIds, status: "owed" };
}

async function isOwnCourse(
  tx: TransactionClient,
  { courseId, isNamed, payer }: { courseId: string; isNamed?: false; payer: WritingPayer },
): Promise<boolean> {
  const count = await tx.$count(
    tables.courses,
    matching.courses({
      archivedAt: { isNull: true },
      id: courseId,
      organizationId: payer.organizationId,
      userId: { isNull: true },
      ...(isNamed === false && {
        OR: [{ outlineStatus: { isNull: true } }, { outlineStatus: { ne: "completed" } }],
      }),
    }),
  );

  return count > 0;
}

type AskedCourse = Asked & { courseId: string };
type CourseAnswer = Promise<WritingRefusal | { status: "notFound" | "owed" }>;

/** The same work asked for twice is paid for once, by whoever asked first. */
async function askForCourse(
  tx: TransactionClient,
  {
    courseId,
    job,
    lessons,
    now = new Date(),
    payer,
    userId,
  }: AskedCourse & { job: "checkCourse" | "writeLanguage"; lessons: number },
): CourseAnswer {
  const { organizationId } = payer;

  if (await isAtWork(tx, { courseId, organizationId })) {
    return { status: "owed" };
  }

  const requestId = randomUUID();

  const held = await holdCourse(tx, {
    courseId,
    isLook: job === "checkCourse",
    lessons,
    now,
    payer,
    requestId,
  });

  if (held.status !== "held") {
    return held;
  }

  const kind = job === "checkCourse" ? "look" : "lessons";
  await openWork(tx, { by: requestId, courseId, kind, organizationId });
  await owe(tx, { input: { courseId, holdId: held.holdId, job, payer, requestId }, userId });
  return { status: "owed" };
}

/**
 * Reads its documents and names its lessons, on us: nothing is held or charged. Nobody can say yes to what isn't there,
 * so a course for Teams is never written one lesson ahead of whoever takes it. The one free course goes on to be
 * written by itself. Every other waits for `writeCourse`, the press that spends.
 */
export async function requestNaming(
  tx: TransactionClient,
  { courseId, now = new Date(), payer, trainingId, userId }: AskedCourse & { trainingId: string },
): Promise<NamingRefusal | { status: "owed" }> {
  const { organizationId } = payer;

  // Many asks at once take turns, for the same course and for the day's limit.
  await lockCourseHome({ homeId: organizationId, transaction: tx });

  if (!(await isOwnCourse(tx, { courseId, isNamed: false, payer }))) {
    return { status: "notFound" };
  }

  if (payer.kind === "free" && !(await claimFreeCourse(tx, { ...payer, courseId, userId }))) {
    return { status: "freeUsed" };
  }

  if (await isAtWork(tx, { courseId, organizationId })) {
    return { status: "owed" };
  }

  if (await hasNamedEnough(tx, { now, organizationId })) {
    return { status: "namedEnough" };
  }

  const requestId = randomUUID();
  const askedAt = now.toISOString();

  await openWork(tx, { by: requestId, courseId, organizationId });

  await changeBrief(tx, {
    change: ({ askedToWrite, namings }) => ({
      // Of a free course that's tried again once the company pays, nobody saw the price yet.
      askedToWrite: payer.kind === "free" ? (askedToWrite ?? askedAt) : null,
      namings: [...namings, askedAt],
    }),
    organizationId,
    trainingId,
  });

  await owe(tx, { input: { courseId, job: "nameCourse", payer, requestId }, userId });
  return { status: "owed" };
}

/** Never part of a free course. `lessons` is how many it writes, and the bill has room for all of them or none is. */
export async function requestLanguageWriting(
  tx: TransactionClient,
  asked: AskedCourse & { lessons: number },
): CourseAnswer {
  if (asked.payer.kind === "free") {
    return { status: "freeUsed" };
  }

  return (await isOwnCourse(tx, asked))
    ? askForCourse(tx, { ...asked, job: "writeLanguage" })
    : { status: "notFound" };
}

/**
 * Reads what changed in its documents, and looks for every rule in its lessons again. Pressed when nobody has to
 * look, as on a page left open since yesterday, it starts nothing.
 */
export async function requestCheck(
  tx: TransactionClient,
  { trainingId, ...asked }: AskedCourse & { trainingId: string },
): CourseAnswer {
  const { courseId, payer } = asked;
  const { organizationId } = payer;

  if ((await findLook(tx, { courseId, organizationId, trainingId })) === null) {
    return { status: "owed" };
  }

  if (payer.kind === "free" && (await findFreeCourseId(tx, payer)) !== courseId) {
    return { status: "freeUsed" };
  }

  return askForCourse(tx, { ...asked, job: "checkCourse", lessons: 0 });
}
