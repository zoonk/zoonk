import "server-only";
import { prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { readWorkNeeds } from "../work/read-work-needs";
import { WORK_NEEDS } from "../work/work-facts";
import { readDoneAlone } from "./count-alone";
import { findGiven, getGivenId, openCourse } from "./given";
import { readTimeZone } from "./returns";

const lessonSchema = z.object({
  id: uuidSchema(),
  isCheck: z.boolean(),
  isDone: z.boolean(),
  isStarted: z.boolean(),
  /** Whether anybody has written it. */
  isWritten: z.boolean(),
  minutes: z.int(),
  title: z.string(),
});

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
    situationId: uuidSchema().nullable(),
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
      readWorkNeeds({ now, organizationId, workIds: work ? [work.id] : [] }),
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
        isStarted: Boolean(part?.lastSeenAt ?? part?.place),
        isWritten: version !== null,
        minutes,
        title,
      })),
      situationId: training.situationId,
      title: training.title,
      today: getDateInTimeZone({ date: now, timeZone }),
      waitsFor: work ? (needs.get(work.id) ?? []) : [],
    };
  },
});
