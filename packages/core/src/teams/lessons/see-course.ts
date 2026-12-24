import "server-only";
import { prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { notThere } from "../access/teams-answer";
import { WORK_NEEDS, type WorkNeed } from "../work/work-facts";
import { readDoneAlone } from "./count-alone";
import { type Given, findGiven, getGivenId, openCourse } from "./given";
import { readNeeds } from "./read-needs";
import { readTimeZone } from "./returns";

const lessonSchema = z.object({
  id: uuidSchema(),
  isCheck: z.boolean(),
  isDone: z.boolean(),
  /** Their practice showed they know it, so it's only there to open. */
  isKnown: z.boolean(),
  isStarted: z.boolean(),
  /** Whether anybody has written it. */
  isWritten: z.boolean(),
  minutes: z.int(),
  title: z.string(),
});

/** The conversation that opens a course. Null when there's none, or practice is off and they never had it. */
async function readPractice(
  db: OwnDb,
  { needs, training: { situationId }, work }: Given & { needs: readonly WorkNeed[] },
) {
  const situation = situationId
    ? await db.teamsSituation.findFirst({ where: { id: situationId } })
    : null;

  if (!situation) {
    return null;
  }

  const { id, title } = situation;

  if (work) {
    const isDone = work.practicedOn !== null;

    return isDone || needs.includes("practice")
      ? { isDone, situationId: id, title, workId: work.id }
      : null;
  }

  const company = await db.teamsCompany.findFirst();

  return company?.chatsOn || company?.callsOn
    ? { isDone: false, situationId: id, title, workId: null }
    : null;
}

/** A course as somebody takes it: its lessons, where they are, and what it asks for besides. */
export const seeCourse = defineOwnRead({
  input: z.strictObject({ givenId: uuidSchema() }),
  name: "seeCourse",
  output: z.object({
    /** They took it alone before anybody gave it, so they're asked whether it counts. */
    canCountAlone: z.boolean(),
    doneOn: z.date().nullable(),
    dueOn: z.date().nullable(),
    givenBy: z.string().nullable(),
    givenId: uuidSchema(),
    /** A law asks for it. */
    isRequired: z.boolean(),
    keptBy: z.string().nullable(),
    language: z.string(),
    lessons: z.array(lessonSchema),
    /** The conversation that opens it, while the company has practice on or once they had it. */
    practice: z
      .object({
        isDone: z.boolean(),
        situationId: uuidSchema(),
        title: z.string(),
        /** Null for a course they took alone. */
        workId: uuidSchema().nullable(),
      })
      .nullable(),
    title: z.string(),
    /** Their day, where they are. */
    today: z.date(),
    waitsFor: z.array(z.enum(WORK_NEEDS)),
  }),
  run: async ({ actor, db, now }, { givenId }) => {
    const given = await findGiven(db, givenId);
    const { organizationId } = actor;
    const opened = given && (await openCourse({ client: prisma, db, organizationId }, given));

    if (!opened) {
      return notThere();
    }

    const { language, lessons, training, work } = opened;

    const assignment = work
      ? await db.teamsAssignment.findFirst({ where: { id: work.assignmentId } })
      : null;

    const [names, needs, doneAlone, timeZone] = await Promise.all([
      db.names.findMany({
        where: { id: { in: [assignment?.givenById, training.keeperId].flatMap((id) => id ?? []) } },
      }),
      readNeeds({ now, organizationId, works: work ? [work] : [] }),
      readDoneAlone(db, { ...opened, now }),
      readTimeZone(db),
    ]);

    const nameOf = (id?: string | null) => names.find((person) => person.id === id)?.name ?? null;

    return {
      canCountAlone: doneAlone !== null,
      doneOn: work?.doneOn ?? null,
      dueOn: work?.dueOn ?? null,
      givenBy: nameOf(assignment?.givenById),
      givenId: getGivenId(opened),
      isRequired: training.cardId !== null,
      keptBy: nameOf(training.keeperId),
      language,
      lessons: lessons.map(({ id, isCheck, minutes, part, title, version }) => ({
        id,
        isCheck,
        isDone: Boolean(part?.doneAt),
        isKnown: Boolean(part?.isOptional && !part.doneAt),
        isStarted: Boolean(part?.lastSeenAt ?? part?.place),
        isWritten: version !== null,
        minutes,
        title,
      })),
      practice: await readPractice(db, {
        needs: (work && needs.get(work.id)) ?? [],
        training,
        work,
      }),
      title: training.title,
      today: getDateInTimeZone({ date: now, timeZone }),
      waitsFor: (work && needs.get(work.id)) ?? [],
    };
  },
});
