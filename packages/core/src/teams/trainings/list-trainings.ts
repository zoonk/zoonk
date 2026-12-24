import { type TransactionClient, prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { findLawCourse } from "../../requirements/course-hours";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsRead } from "../access/define-teams-capability";
import { countMissing } from "../required/company-part";
import { readBrief } from "./brief";

const MAX_TRAININGS = 500;

const trainingSchema = z.object({
  documents: z.int(),
  id: uuidSchema(),
  /** A law's course they take as we wrote it. While it's a draft, it waits for the company's own part. */
  isOurs: z.boolean(),
  /** A law asks for it. */
  isRequired: z.boolean(),
  keeper: z.object({ id: uuidSchema(), name: z.string() }).nullable(),
  languages: z.array(z.string()),
  lessons: z.int(),
  /** Things its documents say, or somebody asked, that nobody settled. For one of ours, what only the company can say. */
  open: z.int(),
  state: z.enum(["draft", "ready"]),
  title: z.string(),
  /** Still being named or written. */
  writing: z.boolean(),
});

/** The courses a company has, the drafts included. */
export const KEPT_TRAININGS = { state: { not: "retired" } } as const;

type CourseSize = { isWriting: boolean; lessons: number };

export async function measureCourses(
  db: TransactionClient,
  editions: readonly { chapterIds: string[]; courseId: string }[],
): Promise<Map<string, CourseSize>> {
  const courseIds = editions.map(({ courseId }) => courseId);
  const picked = editions.flatMap(({ chapterIds }) => chapterIds);

  const [courses, chapters] = await Promise.all([
    db.course.findMany({
      select: { id: true, outlineStatus: true },
      where: { id: { in: courseIds } },
    }),
    db.courseChapter.findMany({
      select: {
        chapter: {
          select: { lessons: { select: { lesson: { select: { contentStatus: true } } } } },
        },
        chapterId: true,
        courseId: true,
      },
      where: { courseId: { in: courseIds } },
    }),
  ]);

  const some = new Set(picked);
  const byCourse = Map.groupBy(chapters, ({ courseId }) => courseId);

  const isPicking = new Set(
    editions.filter(({ chapterIds }) => chapterIds.length > 0).map(({ courseId }) => courseId),
  );

  return new Map(
    courses.map(({ id, outlineStatus }) => {
      const lessons = (byCourse.get(id) ?? [])
        .filter(({ chapterId }) => !isPicking.has(id) || some.has(chapterId))
        .flatMap(({ chapter }) => chapter.lessons);

      const isNaming = outlineStatus === "pending" || outlineStatus === "running";

      return [
        id,
        {
          isWriting: isNaming || lessons.some(({ lesson }) => lesson.contentStatus === "running"),
          lessons: lessons.length,
        },
      ];
    }),
  );
}

/** Everything the company can give as a course, the drafts included. */
export const listTrainings = defineTeamsRead({
  input: z.strictObject({}),
  name: "listTrainings",
  needs: "writes",
  output: z.array(trainingSchema),
  reach: "company",
  run: async ({ actor: { seesNames }, db }) => {
    const trainings = await db.teamsTraining.findMany({
      include: {
        _count: { select: { points: { where: { state: "open" } } } },
        editions: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
        keeper: { select: { id: true, name: true } },
      },
      orderBy: [{ title: "asc" }, { id: "asc" }],
      take: MAX_TRAININGS,
      where: KEPT_TRAININGS,
    });

    const sizes = await measureCourses(
      prisma,
      trainings.flatMap(({ editions }) => editions.slice(0, 1)),
    );

    return trainings.map((training) => {
      const { _count, brief, cardId, editions, id, keeper, state, title } = training;
      const { documentIds, questions } = readBrief(brief);
      const size = sizes.get(editions[0]?.courseId ?? "");
      const ours = cardId && editions.length === 0 ? findLawCourse({ id: cardId }) : null;
      const card = ours && cardId ? findLawCard(cardId) : null;

      return {
        documents: documentIds.length,
        id,
        isOurs: cardId !== null && editions.length === 0,
        isRequired: cardId !== null,
        keeper: seesNames ? keeper : null,
        languages: editions.map(({ language }) => language),
        // Ours ends with the questions on all of it.
        lessons: ours ? ours.lessons.length + 1 : (size?.lessons ?? 0),
        open:
          _count.points +
          questions.filter(({ answer }) => answer === null).length +
          (card && state === "draft" ? countMissing(card, training) : 0),
        state: state === "ready" ? ("ready" as const) : ("draft" as const),
        title,
        writing: size?.isWriting ?? false,
      };
    });
  },
  tool: true,
});
