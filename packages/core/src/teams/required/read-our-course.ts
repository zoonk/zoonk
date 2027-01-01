import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { cacheTag } from "next/cache";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type LawCard, type Requirement } from "../../requirements/requirement-contract";
import { findRequirement } from "../../requirements/requirements";
import { getTeamsTag } from "../access/run-teams-capability";
import { systemDb } from "../access/system-db";
import { findOurCompany } from "../our-company";
import { readLawLessonPictures } from "../pictures/law-lesson-pictures";
import { GIVE_WORK, isGoing, readBrief } from "../trainings/brief";
import { findTeachableCourse } from "../trainings/find-teachable-course";
import { EDITIONS_IN_ORDER } from "../trainings/in-order";
import { hasFailed, pickEditions } from "../writing/law-courses";
import { listLawLessons } from "./_utils/law-lessons";

const lessonSchema = z.object({
  /** Somebody asked for it, nobody works on it, and it isn't there. */
  hasFailed: z.boolean(),
  /** Null until the whole course is there: nobody opens half of one. */
  id: uuidSchema().nullable(),
  isWritten: z.boolean(),
  minutes: z.int(),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
});

export const ourCourseSchema = z.object({
  /** `waiting`: no company gave it yet, or what was asked for failed. */
  course: z.enum(["waiting", "writing", "written"]),
  /** Each language somebody asked for that isn't there, and that nobody works on. */
  failedLanguages: z.array(z.string()),
  hasFailed: z.boolean(),
  /** Our run is at work: writing one of the languages the reader's company has, or giving it to whoever waits. */
  isGoing: z.boolean(),
  /** What its lessons are in: the reader's, or the first one it's whole in. */
  language: z.string(),
  lessons: z.array(lessonSchema),
});

export type OurLesson = z.output<typeof lessonSchema>;
export type OurCourse = z.output<typeof ourCourseSchema>;

async function findOurs(tx: TransactionClient, cardId: string) {
  const organizationId = await findOurCompany(tx);

  const training = organizationId
    ? await systemDb(tx, organizationId).query.teamsTrainings.findFirst({
        where: { cardId, state: { ne: "retired" } },
        with: { editions: EDITIONS_IN_ORDER },
      })
    : null;

  return training ?? null;
}

/** For a page that keeps what it read: it reads again once one of our courses opens. */
export async function tagOurCourses(): Promise<void> {
  const organizationId = await findOurCompany();

  if (organizationId) {
    cacheTag(getTeamsTag(organizationId));
  }
}

/** By its card alone, before our daily round has outlined it. */
function readFromCard(
  card: Requirement,
  { locale, pictureOf }: { locale: string; pictureOf: (place: number) => OurLesson["picture"] },
): OurCourse {
  return {
    course: "waiting",
    failedLanguages: [],
    hasFailed: false,
    isGoing: false,
    language: locale,
    lessons: listLawLessons({ card, language: locale }).map(({ minutes, title }, place) => ({
      hasFailed: false,
      id: null,
      isWritten: false,
      minutes,
      picture: pictureOf(place),
      title,
    })),
  };
}

/**
 * Our course on a law, the same for every company and for whoever has no account, in the reader's language where it
 * has one. It's written once, in the first language somebody asked for, so that one says how far it is. Each lesson's
 * picture is its card's, whatever its writer drew. Reading it starts nothing. Null for a law we have no lessons on.
 */
export async function readOurCourse(
  {
    cardId,
    languages,
    locale,
  }: {
    cardId: LawCard["id"];
    /** The company's, which waits for no other. Left out, all it has. */
    languages?: readonly string[];
    locale: string;
  },
  tx: TransactionClient = db,
): Promise<OurCourse | null> {
  const card = findRequirement(cardId);

  if (!card) {
    return null;
  }

  const [training, pictureOf] = await Promise.all([
    findOurs(tx, cardId),
    readLawLessonPictures(card, tx),
  ]);

  const whole = training?.editions.filter(({ readyAt }) => readyAt !== null) ?? [];
  const isWhole = whole.length > 0;
  const editions = isWhole ? whole : (training?.editions ?? []);
  const [first] = editions;

  if (!training || !first) {
    return readFromCard(card, { locale, pictureOf });
  }

  const { organizationId } = training;
  const shown = editions.find(({ language }) => language === locale) ?? first;
  const brief = readBrief(training.brief);

  const [made, named] = await Promise.all(
    [first, shown].map(({ courseId }) => findTeachableCourse(tx, { courseId, organizationId })),
  );

  const failed = training.editions.filter((edition) => hasFailed(brief, edition));
  const isAtWork = training.editions.some(({ courseId }) => isGoing(brief, courseId));
  const isLost = !isWhole && !isAtWork && failed.length > 0;
  const unwritten = isAtWork ? "writing" : "waiting";

  const awaited =
    isWhole && languages ? pickEditions(training.editions, languages) : training.editions;

  return {
    course: isWhole ? "written" : unwritten,
    failedLanguages: failed.map(({ language }) => language),
    hasFailed: isLost,
    isGoing: [GIVE_WORK, ...awaited.map(({ courseId }) => courseId)].some((work) =>
      isGoing(brief, work),
    ),
    language: shown.language,
    lessons: (made?.lessons ?? []).map(({ id, isWritten, minutes, title }, place) => {
      const said = named?.lessons[place];

      return {
        hasFailed: isLost && !isWritten,
        id: isWhole ? (said?.id ?? id) : null,
        isWritten,
        minutes,
        picture: pictureOf(place),
        title: said?.title ?? title,
      };
    }),
  };
}
