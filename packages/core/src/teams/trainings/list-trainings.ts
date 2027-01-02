import { type Filter, type TransactionClient, asc, db } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { findLawCourse } from "../../requirements/course-hours";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readPictures } from "../pictures/read-pictures";
import { listMissingNeeds } from "../required/company-part";
import { findTaughtInPerson } from "../work/find-taught-in-person";
import { isGoing, isNamedOnly, isUnchecked, readBrief } from "./brief";
import { EDITIONS_IN_ORDER } from "./in-order";

const MAX_TRAININGS = 500;

const trainingSchema = z.object({
  documents: z.int(),
  id: uuidSchema(),
  /** Only a person can teach it. */
  isInPerson: z.boolean(),
  /** Its lessons have names, or are getting them, and nobody said to write them yet. */
  isNamedOnly: z.boolean(),
  /** Anybody at the company may take it. */
  isOpen: z.boolean(),
  isOurs: z.boolean(),
  isRequired: z.boolean(),
  /** Nobody knows yet what it leaves out. */
  isUnchecked: z.boolean(),
  keeper: z.object({ id: uuidSchema(), name: z.string() }).nullable(),
  languages: z.array(z.string()),
  lessons: z.int(),
  open: z.int(),
  picture: lessonIconSchema.nullable(),
  state: z.enum(["draft", "ready"]),
  title: z.string(),
  writing: z.boolean(),
});

export const KEPT_TRAININGS = { state: { ne: "retired" } } satisfies Filter<"teamsTrainings">;

/** How many lessons people get of each, or of the part of it that was picked. */
export async function measureCourses(
  client: TransactionClient,
  editions: readonly { chapterIds: string[]; courseId: string }[],
): Promise<Map<string, number>> {
  const placed = await client.query.courseChapters.findMany({
    columns: { chapterId: true, courseId: true },
    where: { courseId: { in: editions.map(({ courseId }) => courseId) } },
    with: {
      chapter: {
        columns: {},
        with: {
          lessons: {
            columns: { lessonId: true },
            with: { lesson: { columns: { setAsideAt: true } } },
          },
        },
      },
      course: { columns: {}, with: { organization: { columns: { slug: true } } } },
    },
  });

  const picked = new Map(editions.map(({ chapterIds, courseId }) => [courseId, chapterIds]));

  return placed.reduce((sizes, { chapter, chapterId, course, courseId }) => {
    const some = picked.get(courseId) ?? [];
    const isCatalog = course.organization?.slug === AI_ORG_SLUG;

    const lessons = chapter.lessons.filter(
      ({ lesson }) => !isCatalog || lesson.setAsideAt === null,
    ).length;

    return some.length === 0 || some.includes(chapterId)
      ? sizes.set(courseId, (sizes.get(courseId) ?? 0) + lessons)
      : sizes;
  }, new Map<string, number>());
}

export const listTrainings = defineTeamsRead({
  input: z.strictObject({}),
  name: "listTrainings",
  needs: "writes",
  output: z.array(trainingSchema),
  reach: "company",
  run: async ({ actor: { seesNames }, db: client }) => {
    const trainings = await client.query.teamsTrainings.findMany({
      limit: MAX_TRAININGS,
      orderBy: (row) => [asc(row.title), asc(row.id)],
      where: KEPT_TRAININGS,
      with: {
        editions: EDITIONS_IN_ORDER,
        keeper: { columns: { id: true, name: true } },
        points: { columns: { id: true }, where: { state: "open" } },
      },
    });

    const sizes = await measureCourses(
      db,
      trainings.flatMap(({ editions }) => editions.slice(0, 1)),
    );

    const [pictureOf, inPerson] = await Promise.all([
      readPictures(trainings),
      findTaughtInPerson(client, { trainingIds: trainings.map(({ id }) => id) }),
    ]);

    return trainings.map((training) => {
      const { cardId, editions, id, keeper, points, state, title } = training;
      const brief = readBrief(training.brief);
      const { documentIds, questions } = brief;
      const courseId = editions[0]?.courseId ?? "";
      const ours = cardId && editions.length === 0 ? findLawCourse({ id: cardId }) : null;
      const card = ours && cardId ? findLawCard(cardId) : null;

      return {
        documents: documentIds.length,
        id,
        isInPerson: inPerson.has(id),
        isNamedOnly: isNamedOnly(brief),
        isOpen: training.isOpen,
        isOurs: cardId !== null && editions.length === 0,
        isRequired: cardId !== null,
        isUnchecked: isUnchecked(brief, courseId),
        keeper: seesNames ? keeper : null,
        languages: editions.map(({ language }) => language),
        lessons: ours ? ours.lessons.length + 1 : (sizes.get(courseId) ?? 0),
        open:
          points.length +
          questions.filter(({ answer }) => answer === null).length +
          (card && state === "draft" ? listMissingNeeds(card, training).length : 0),
        picture: pictureOf(training),
        state: state === "ready" ? ("ready" as const) : ("draft" as const),
        title,
        writing: isGoing(brief, courseId),
      };
    });
  },
  tool: true,
});
