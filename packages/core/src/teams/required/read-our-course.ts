import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type LawCard } from "../../requirements/requirement-contract";
import { systemDb } from "../access/system-db";
import { findOurCompany } from "../our-company";
import { readLessonPictures } from "../pictures/lesson-pictures";
import { isGoing, readBrief } from "../trainings/brief";
import { findTeachableCourse } from "../trainings/find-teachable-course";
import { EDITIONS_IN_ORDER } from "../trainings/in-order";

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
  hasFailed: z.boolean(),
  /** Our run is at work: writing one of its languages, or giving a whole one to whoever waits. */
  isGoing: z.boolean(),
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

/**
 * Our course on a law, the same for every company and for whoever has no account, in the reader's language where it
 * has one. It's written once, in the first language somebody asked for, so that one says how far it is. Reading it
 * starts nothing. Null for a law with no course of ours.
 */
export async function readOurCourse(
  { cardId, locale }: { cardId: LawCard["id"]; locale: string },
  tx: TransactionClient = db,
): Promise<OurCourse | null> {
  const training = await findOurs(tx, cardId);
  const whole = training?.editions.filter(({ readyAt }) => readyAt !== null) ?? [];
  const isWhole = whole.length > 0;
  const editions = isWhole ? whole : (training?.editions ?? []);
  const [first] = editions;

  if (!training || !first) {
    return null;
  }

  const { organizationId } = training;
  const shown = editions.find(({ language }) => language === locale) ?? first;

  const [made, named] = await Promise.all(
    [first, shown].map(({ courseId }) => findTeachableCourse(tx, { courseId, organizationId })),
  );

  const lessonIds = made?.lessons.map(({ id }) => id) ?? [];
  const states = await getLessonGenerationStates(lessonIds, tx);
  const pictureOf = await readLessonPictures(lessonIds);
  const brief = readBrief(training.brief);
  const isAtWork = training.editions.some(({ courseId }) => isGoing(brief, courseId));

  const isBegun = [...states.values()].some(({ status }) => status !== "notStarted");
  const hasFailed = !isWhole && !isAtWork && isBegun;

  const lessons = (made?.lessons ?? []).map(({ id, isWritten, minutes, title }, place) => {
    const said = named?.lessons[place];

    return {
      hasFailed: hasFailed && !isWritten,
      id: isWhole ? (said?.id ?? id) : null,
      isWritten,
      minutes,
      picture: pictureOf(id),
      title: said?.title ?? title,
    };
  });

  if (isWhole) {
    return { course: "written", hasFailed, isGoing: isAtWork, lessons };
  }

  return { course: isAtWork ? "writing" : "waiting", hasFailed, isGoing: isAtWork, lessons };
}
