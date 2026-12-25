import { db, type Filter, type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { findLawCourse } from "../../requirements/course-hours";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsRead } from "../access/define-teams-capability";
import { countMissing } from "../required/company-part";
import { isGoing, isUnchecked, readBrief } from "./brief";
import { EDITIONS_IN_ORDER } from "./in-order";

const MAX_TRAININGS = 500;

const trainingSchema = z.object({
  documents: z.int(),
  id: uuidSchema(),
  isOurs: z.boolean(),
  isRequired: z.boolean(),
  /** Nobody knows yet what it leaves out. */
  isUnchecked: z.boolean(),
  keeper: z.object({ id: uuidSchema(), name: z.string() }).nullable(),
  languages: z.array(z.string()),
  lessons: z.int(),
  open: z.int(),
  state: z.enum(["draft", "ready"]),
  title: z.string(),
  writing: z.boolean(),
});

export const KEPT_TRAININGS = { state: { ne: "retired" } } satisfies Filter<"teamsTrainings">;

/** How many lessons each has, or the part of it that was picked. */
export async function measureCourses(
  client: TransactionClient,
  editions: readonly { chapterIds: string[]; courseId: string }[],
): Promise<Map<string, number>> {
  const placed = await client.courseChapter.findMany({
    select: {
      chapter: { select: { _count: { select: { lessons: true } } } },
      chapterId: true,
      courseId: true,
    },
    where: { courseId: { in: editions.map(({ courseId }) => courseId) } },
  });

  const picked = new Map(editions.map(({ chapterIds, courseId }) => [courseId, chapterIds]));

  return placed.reduce((sizes, { chapter, chapterId, courseId }) => {
    const some = picked.get(courseId) ?? [];

    return some.length === 0 || some.includes(chapterId)
      ? sizes.set(courseId, (sizes.get(courseId) ?? 0) + chapter._count.lessons)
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
    const trainings = await client.teamsTraining.findMany({
      include: {
        _count: { select: { points: { where: { state: "open" } } } },
        editions: EDITIONS_IN_ORDER,
        keeper: { select: { id: true, name: true } },
      },
      orderBy: [{ title: "asc" }, { id: "asc" }],
      take: MAX_TRAININGS,
      where: KEPT_TRAININGS,
    });

    const sizes = await measureCourses(
      db,
      trainings.flatMap(({ editions }) => editions.slice(0, 1)),
    );

    return trainings.map((training) => {
      const { _count, cardId, editions, id, keeper, state, title } = training;
      const brief = readBrief(training.brief);
      const { documentIds, questions } = brief;
      const courseId = editions[0]?.courseId ?? "";
      const ours = cardId && editions.length === 0 ? findLawCourse({ id: cardId }) : null;
      const card = ours && cardId ? findLawCard(cardId) : null;

      return {
        documents: documentIds.length,
        id,
        isOurs: cardId !== null && editions.length === 0,
        isRequired: cardId !== null,
        isUnchecked: isUnchecked(brief, courseId),
        keeper: seesNames ? keeper : null,
        languages: editions.map(({ language }) => language),
        lessons: ours ? ours.lessons.length + 1 : (sizes.get(courseId) ?? 0),
        open:
          _count.points +
          questions.filter(({ answer }) => answer === null).length +
          (card && state === "draft" ? countMissing(card, training) : 0),
        state: state === "ready" ? ("ready" as const) : ("draft" as const),
        title,
        writing: isGoing(brief, courseId),
      };
    });
  },
  tool: true,
});
