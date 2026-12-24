import "server-only";
import { prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readAsked } from "../../practice/asked-to-show";
import { isBack, listComingBack } from "../../practice/coming-back";
import { PRACTICE_MINUTES } from "../../practice/practice-minutes";
import { defineOwnRead } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import {
  type Given,
  type OutlinedCourse,
  countMinutes,
  listLeft,
  outlineCourses,
} from "../lessons/given";
import { readNeeds } from "../lessons/read-needs";
import { readReturns, readTimeZone } from "../lessons/returns";
import { myMonthTodaySchema, readMyMonthToday } from "../path/my-month";
import { WORK_NEEDS, type WorkNeed } from "../work/work-facts";

const GIVEN_KINDS = ["language", "meeting", "news", "situation", "task", "training"] as const;

const itemSchema = z.object({
  /** The hour of its day, for something of a first week. */
  atTime: z.string().nullable(),
  dueOn: z.date().nullable(),
  givenBy: z.string().nullable(),
  id: uuidSchema(),
  isRequired: z.boolean(),
  isStarted: z.boolean(),
  kind: z.enum(GIVEN_KINDS),
  /** The language to learn. */
  language: z.string().nullable(),
  /** Of a course. */
  lessons: z.object({ done: z.int(), total: z.int() }).nullable(),
  /** What's left of it, the same for everybody who is there. */
  minutes: z.int().nullable(),
  /** The lesson a course goes on with. */
  nextLessonId: uuidSchema().nullable(),
  situationId: uuidSchema().nullable(),
  title: z.string().nullable(),
  /** Of a course: what comes next in it. */
  waitsFor: z.enum(WORK_NEEDS).nullable(),
  /** Who says it's done, when it isn't them. */
  waitsForPerson: z.string().nullable(),
  /** What to do, who to meet or what changed. */
  words: z.string().nullable(),
});

export type TodayItem = z.output<typeof itemSchema>;

/** What of a first month opens a page. The rest is ticked where it's listed. */
const OPENED: ReadonlySet<string> = new Set(["learn", "practice"]);

const NO_COURSE = {
  isRequired: false,
  lessons: null,
  minutes: null,
  nextLessonId: null,
  waitsFor: null,
} satisfies Partial<TodayItem>;

/** What's left of a course, and how long anything else takes. */
function toLength(
  kind: TodayItem["kind"],
  { course, needs }: { course?: OutlinedCourse; needs: readonly WorkNeed[] },
) {
  if (!course) {
    return { ...NO_COURSE, minutes: kind === "situation" ? PRACTICE_MINUTES : null };
  }

  const left = listLeft(course);

  return {
    isRequired: course.training.cardId !== null,
    lessons: { done: course.lessons.length - left.length, total: course.lessons.length },
    minutes: countMinutes(left),
    nextLessonId: left[0]?.id ?? null,
    waitsFor: needs[0] ?? null,
  };
}

/** Each given course as they have it, by its work. One they couldn't open isn't there. */
async function readCourses(
  db: OwnDb,
  { organizationId, given }: { given: readonly Given[]; organizationId: string },
): Promise<Map<string, OutlinedCourse>> {
  const courses = await outlineCourses({ client: prisma, db, organizationId }, given);

  return new Map(
    courses.flatMap((course) => (course?.work ? [[course.work.id, course] as const] : [])),
  );
}

type Placed = Pick<TodayItem, "atTime" | "dueOn" | "id" | "minutes">;

/** The nearest day first, then the shortest. Something whose day passed stays first until it's done. */
export function byDayThenLength(a: Placed, b: Placed): number {
  const day = ({ dueOn }: Placed) => (dueOn ? Number(dueOn) : Infinity);
  const length = ({ minutes }: Placed) => minutes ?? 0;

  return (
    (day(a) === day(b) ? 0 : day(a) - day(b)) ||
    (a.atTime ?? "").localeCompare(b.atTime ?? "") ||
    length(a) - length(b) ||
    a.id.localeCompare(b.id)
  );
}

/** What's open for them, in the order to do it. A course nobody can open yet isn't on it. */
async function readOpenWork(
  db: OwnDb,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<TodayItem[]> {
  const works = await db.teamsWork.findMany({ where: { doneOn: null } });

  const idsOf = (key: "situationId" | "trainingId") => works.flatMap((work) => work[key] ?? []);

  const [assignments, trainings, situations, needs] = await Promise.all([
    db.teamsAssignment.findMany({
      where: { id: { in: works.map(({ assignmentId }) => assignmentId) } },
    }),
    db.teamsTraining.findMany({ where: { id: { in: idsOf("trainingId") } } }),
    db.teamsSituation.findMany({ where: { id: { in: idsOf("situationId") } } }),
    readNeeds({ now, organizationId, works: works.filter(({ kind }) => kind === "training") }),
  ]);

  const given = works.flatMap((work) => {
    const training = work.kind === "training" && trainings.find(({ id }) => id === work.trainingId);
    return training ? [{ training, work }] : [];
  });

  const [names, courses] = await Promise.all([
    db.names.findMany({
      where: {
        id: {
          in: assignments.flatMap(({ checkerId, givenById }) =>
            [checkerId, givenById].flatMap((id) => id ?? []),
          ),
        },
      },
    }),
    readCourses(db, { given, organizationId }),
  ]);

  const nameOf = (id?: string | null) => names.find((person) => person.id === id)?.name ?? null;

  const toItem = (work: (typeof works)[number]): TodayItem => {
    const { assignmentId, dueOn, id, kind, situationId, startedOn, trainingId } = work;
    const assignment = assignments.find((item) => item.id === assignmentId);
    const training = trainings.find((item) => item.id === trainingId);
    const situation = situations.find((item) => item.id === situationId);

    return {
      ...toLength(kind, { course: courses.get(id), needs: needs.get(id) ?? [] }),
      atTime: assignment?.atTime ?? null,
      dueOn,
      givenBy: nameOf(assignment?.givenById),
      id,
      isStarted: startedOn !== null,
      kind,
      language: assignment?.language ?? null,
      situationId: situationId ?? training?.situationId ?? null,
      title: courses.get(id)?.title ?? training?.title ?? situation?.title ?? null,
      waitsForPerson: nameOf(assignment?.checkerId),
      words: assignment?.words ?? null,
    };
  };

  return works
    .filter(({ id, kind }) => kind !== "training" || courses.has(id))
    .map((work) => toItem(work))
    .toSorted(byDayThenLength);
}

const answerSchema = z.object({
  /** Who answered. */
  from: z.string().nullable(),
  id: uuidSchema(),
  /** A question or something they said is wrong, or a practice they showed. */
  kind: z.enum(["note", "practice"]),
  words: z.string(),
});

async function readAnswersWaiting(db: OwnDb): Promise<z.output<typeof answerSchema>[]> {
  const [notes, shown] = await Promise.all([
    db.teamsNote.findMany({ where: { answerSeenAt: null, answeredAt: { not: null } } }),
    db.teamsShownPractice.findMany({ where: { answerSeenAt: null, answeredAt: { not: null } } }),
  ]);

  const names = await db.names.findMany({
    where: { id: { in: [...notes, ...shown].flatMap(({ toId }) => toId ?? []) } },
  });

  const toAnswer = (
    { answer, id, toId }: { answer: string | null; id: string; toId: string | null },
    kind: "note" | "practice",
  ) => ({
    from: names.find((person) => person.id === toId)?.name ?? null,
    id,
    kind,
    words: answer ?? "",
  });

  return [
    ...notes.map((note) => toAnswer(note, "note")),
    ...shown.map((practice) => toAnswer(practice, "practice")),
  ];
}

/** Something they still have open is already on the page, so it doesn't come twice. */
async function readComingBack(
  db: OwnDb,
  { open, timeZone, today }: { open: readonly TodayItem[]; timeZone: string; today: Date },
): Promise<{ situationId: string; title: string }[]> {
  const [company, runs] = await Promise.all([
    db.teamsCompany.findFirst(),
    db.practiceRun.findMany({ where: { situationId: { not: null } } }),
  ]);

  const isOpen = new Set(open.map(({ situationId }) => situationId));

  // Nobody new writes where a practice can't start: the company closed, or turned chats off.
  const back =
    company?.chatsOn && !company.closedAt
      ? listComingBack(runs, timeZone).filter((one) => isBack(one, today))
      : [];

  const ids = back.map(({ situationId }) => situationId).filter((id) => !isOpen.has(id));

  const situations = await db.teamsSituation.findMany({
    orderBy: [{ title: "asc" }, { id: "asc" }],
    where: { id: { in: ids }, state: "ready" },
  });

  return situations.map(({ id, title }) => ({ situationId: id, title }));
}

/** What to do now, who gave it and by when. Only what the company gave, and what's theirs from it. */
export const seeToday = defineOwnRead({
  input: z.strictObject({}),
  name: "seeToday",
  output: z.object({
    answers: z.array(answerSchema),
    /** What they practiced days ago, with somebody new. Each comes once. */
    comingBack: z.array(z.object({ situationId: uuidSchema(), title: z.string() })),
    /** Their last day, once somebody set it. */
    leavesOn: z.date().nullable(),
    /** Today's part of their first month, while it lasts. */
    month: myMonthTodaySchema
      .extend({
        /** What opens each course and practice of it. */
        open: z.array(itemSchema),
      })
      .nullable(),
    open: z.array(itemSchema),
    /** Questions they missed on another day, a few at a time. */
    returns: z.int(),
    /** Whether some come back on another day. */
    returnsLater: z.boolean(),
    /** Whoever gave something asked to be shown one practice of it, which they pick. */
    toShow: z.array(
      z.object({
        /** The only one there is. */
        runId: uuidSchema().nullable(),
        runs: z.int(),
        situationId: uuidSchema(),
        title: z.string(),
        to: z.string(),
        workId: uuidSchema(),
      }),
    ),
    /** Their day, where they are. */
    today: z.date(),
  }),
  run: async ({ actor, db, now }) => {
    const timeZone = await readTimeZone(db);
    const today = getDateInTimeZone({ date: now, timeZone });

    const [answers, asked, everything, returns, person, { month, notListed }] = await Promise.all([
      readAnswersWaiting(db),
      readAsked(db, now),
      readOpenWork(db, { ...actor, now }),
      readReturns(db, { now, timeZone }),
      db.teamsPerson.findFirst(),
      readMyMonthToday(prisma, { ...actor, today }),
    ]);

    const open = everything.filter(({ id }) => !notListed.has(id));
    const comingBack = await readComingBack(db, { open: everything, timeZone, today });

    return {
      answers,
      comingBack,
      leavesOn: person?.leavesOn ?? null,
      month: month && {
        ...month,
        open: everything.filter(({ id }) =>
          month.items.some(({ kind, workId }) => workId === id && OPENED.has(kind)),
        ),
      },
      open,
      returns: returns.due.length,
      returnsLater: returns.laterToo,
      toShow: asked.map(({ runs, situationId, title, to, workId }) => ({
        runId: runs.length === 1 ? (runs[0]?.runId ?? null) : null,
        runs: runs.length,
        situationId,
        title,
        to,
        workId,
      })),
      today,
    };
  },
});
