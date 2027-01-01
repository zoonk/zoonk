import { db } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { loadLessonCovers } from "../../library/lessons/lesson-covers";
import { defineOwnRead } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { notThere } from "../access/teams-answer";
import { shownPersonSchema } from "../people/person-look-contract";
import { readPictures } from "../pictures/read-pictures";
import { practicePersonSchema, readPracticePerson } from "../pictures/read-practice-person";
import { readCompanyWords } from "../required/company-part";
import { excuseSchema, readExcuse } from "../required/read-excuse";
import { WORK_NEEDS, type WorkNeed } from "../work/work-facts";
import { readTimeZone } from "./_utils/read-returns";
import { readDoneAlone } from "./count-alone";
import { type Given, type GivenLesson, findGiven, getGivenId, openCourse } from "./given";
import { readNeeds } from "./read-needs";
import { findGoing } from "./write-ahead";

const lessonSchema = z.object({
  chapterId: uuidSchema().nullable(),
  id: uuidSchema(),
  isCheck: z.boolean(),
  isDone: z.boolean(),
  /** Being written now. When it's neither that nor written, somebody has to ask for it. */
  isGoing: z.boolean(),
  isKnown: z.boolean(),
  isStarted: z.boolean(),
  isWritten: z.boolean(),
  /** What it lets somebody do, under its name. */
  line: z.string().nullable(),
  minutes: z.int(),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
});

async function readPractice(
  database: OwnDb,
  { needs, training: { situationId }, work }: Given & { needs: readonly WorkNeed[] },
) {
  const situation = situationId
    ? await database.query.teamsSituations.findFirst({ where: { id: situationId } })
    : null;

  if (!situation) {
    return null;
  }

  const { id, title } = situation;
  const picture = (await readPictures([situation]))(situation);
  const who = readPracticePerson(situation);

  if (work) {
    const isDone = work.practicedOn !== null;

    return isDone || needs.includes("practice")
      ? { isDone, picture, situationId: id, title, who, workId: work.id }
      : null;
  }

  const company = await database.query.teamsCompanies.findFirst();

  return company?.chatsOn || company?.callsOn
    ? { isDone: false, picture, situationId: id, title, who, workId: null }
    : null;
}

async function showGiver(
  database: OwnDb,
  giver: { id: string; name: string } | undefined,
): Promise<z.output<typeof shownPersonSchema> | null> {
  if (!giver) {
    return null;
  }

  const lookOf = await database.findLooks([giver.id]);
  return { ...giver, look: lookOf(giver.id) };
}

function toShownLesson(
  { chapterId, id, isCheck, isKnown, minutes, part, title, version }: GivenLesson,
  {
    covers,
    going,
  }: {
    covers: Awaited<ReturnType<typeof loadLessonCovers>>;
    going: Awaited<ReturnType<typeof findGoing>>;
  },
) {
  const cover = covers.get(id);

  return {
    chapterId,
    id,
    isCheck,
    isDone: Boolean(part?.doneAt),
    isGoing: going.has(id),
    isKnown: isKnown && !part?.doneAt,
    isStarted: Boolean(part?.lastSeenAt ?? part?.place),
    isWritten: version !== null,
    line: cover?.line || null,
    minutes,
    picture: cover?.picture ?? null,
    title,
  };
}

export const seeCourse = defineOwnRead({
  input: z.strictObject({ givenId: uuidSchema() }),
  name: "seeCourse",
  output: z.object({
    /** They took it alone before anybody gave it, so they're asked whether it counts. */
    canCountAlone: z.boolean(),
    chapters: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    /** What the company wrote about it for its people. Null with nothing written. */
    companyWords: z.object({ isRead: z.boolean() }).nullable(),
    doneOn: z.date().nullable(),
    dueOn: z.date().nullable(),
    excuse: excuseSchema.nullable(),
    givenBy: shownPersonSchema.nullable(),
    givenId: uuidSchema(),
    isRequired: z.boolean(),
    keptBy: z.string().nullable(),
    language: z.string(),
    lessons: z.array(lessonSchema),
    picture: lessonIconSchema.nullable(),
    practice: z
      .object({
        isDone: z.boolean(),
        picture: lessonIconSchema.nullable(),
        situationId: uuidSchema(),
        title: z.string(),
        who: practicePersonSchema.nullable(),
        workId: uuidSchema().nullable(),
      })
      .nullable(),
    title: z.string(),
    today: z.date(),
    waitsFor: z.array(z.enum(WORK_NEEDS)),
  }),
  run: async ({ actor, db: database, now }, { givenId }) => {
    const given = await findGiven(database, givenId);
    const { organizationId } = actor;
    const opened = given && (await openCourse({ client: db, db: database, organizationId }, given));

    if (!opened) {
      return notThere();
    }

    const { chapters, language, lessons, training, work } = opened;

    const assignment = work
      ? await database.query.teamsAssignments.findFirst({ where: { id: work.assignmentId } })
      : null;

    const unwritten = lessons.flatMap(({ id, version }) => (version === null ? [id] : []));

    const [names, needs, doneAlone, timeZone, going] = await Promise.all([
      database.names.findMany({
        where: { id: { in: [assignment?.givenById, training.keeperId].flatMap((id) => id ?? []) } },
      }),
      readNeeds({ now, organizationId, works: work ? [work] : [] }),
      readDoneAlone(database, { ...opened, now }),
      readTimeZone(database),
      findGoing(db, { lessonIds: unwritten, now, organizationId }),
    ]);

    const today = getDateInTimeZone({ date: now, timeZone });

    const [pictureOf, covers, givenBy] = await Promise.all([
      readPictures([training]),
      loadLessonCovers({ lessonIds: lessons.map(({ id }) => id) }),
      showGiver(
        database,
        names.find(({ id }) => id === assignment?.givenById),
      ),
    ]);

    const nameOf = (id?: string | null) => names.find((person) => person.id === id)?.name ?? null;

    return {
      canCountAlone: doneAlone !== null,
      chapters,
      companyWords:
        work && readCompanyWords(training)
          ? { isRead: !needs.get(work.id)?.includes("companyWords") }
          : null,
      doneOn: work?.doneOn ?? null,
      dueOn: work?.dueOn ?? null,
      excuse:
        work && !work.doneOn
          ? await readExcuse({ organizationId, personId: actor.personId, today, work })
          : null,
      givenBy,
      givenId: getGivenId(opened),
      isRequired: training.cardId !== null,
      keptBy: nameOf(training.keeperId),
      language,
      lessons: lessons.map((lesson) => toShownLesson(lesson, { covers, going })),
      picture: pictureOf(training),
      practice: await readPractice(database, {
        needs: (work && needs.get(work.id)) ?? [],
        training,
        work,
      }),
      title: opened.title,
      today,
      waitsFor: (work && needs.get(work.id)) ?? [],
    };
  },
});
