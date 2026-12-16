import {
  type CourseChapterWhereInput,
  type CourseLevel,
  type TransactionClient,
  prisma,
} from "@zoonk/db";
import { toSlug } from "@zoonk/utils/string";
import "server-only";
import { listFinishedLessonIds } from "../../lesson-player/_utils/lesson-runs";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { getDefaultLessonMinutes } from "../../library/lessons/lesson-minutes";

/**
 * The lesson the first of the matching chapters opens on, with the skill it teaches. Null when that
 * chapter isn't outlined, so a later chapter never stands in for the course's start.
 */
export async function findChapterStart({
  client = prisma,
  skipFinished = false,
  userId,
  where,
}: {
  client?: TransactionClient;
  /** Leaves out the lessons the learner already finished. */
  skipFinished?: boolean;
  userId: string | null;
  where: CourseChapterWhereInput;
}) {
  const visible = libraryRowsVisibleTo(userId);

  const placement = await client.courseChapter.findFirst({
    orderBy: [{ level: "asc" }, { position: "asc" }],
    select: {
      area: true,
      chapter: {
        select: {
          goalSkills: {
            orderBy: { createdAt: "asc" },
            select: { skill: { select: { description: true, id: true, name: true } } },
            where: { skill: visible },
          },
          lessons: {
            orderBy: { position: "asc" },
            select: {
              lesson: {
                select: {
                  estimatedMinutes: true,
                  id: true,
                  identityKey: true,
                  skills: { select: { skillId: true } },
                  targetLanguage: true,
                  title: true,
                },
              },
            },
            where: { lesson: { ...visible, setAsideAt: null } },
          },
          outlineStatus: true,
        },
      },
      level: true,
    },
    where: { AND: [{ chapter: visible }, where] },
  });

  if (placement?.chapter.outlineStatus !== "completed") {
    return null;
  }

  const { area, chapter, level } = placement;
  const lessons = chapter.lessons.map((entry) => entry.lesson);

  const finished =
    skipFinished && userId
      ? await listFinishedLessonIds({
          client,
          lessonIds: lessons.map((lesson) => lesson.id),
          userId,
        })
      : new Set<string>();

  const lesson = lessons.find(({ id }) => !finished.has(id));

  if (!lesson) {
    return null;
  }

  const linked = new Set(lesson.skills.map((tag) => tag.skillId));
  const tags = chapter.goalSkills.map((tag) => tag.skill);
  const taught = tags.find((tag) => linked.has(tag.id)) ?? tags[0];

  return taught
    ? {
        lesson: { id: lesson.id, minutes: getDefaultLessonMinutes(lesson), title: lesson.title },
        skill: {
          area,
          description: taught.description,
          estimatedLessons: lessons.length,
          id: taught.id,
          key: toSlug(taught.name) || taught.id,
          level,
          name: taught.name,
        },
      }
    : null;
}

/** A language opens on the band's first chapter learners talk through, else on its first one. */
export async function findBandOpening({
  courseId,
  isLanguage,
  level,
  ...from
}: Omit<Parameters<typeof findChapterStart>[0], "where"> & {
  courseId: string;
  isLanguage: boolean;
  level: CourseLevel;
}) {
  const band = { courseId, level };

  const spoken = isLanguage
    ? await findChapterStart({
        ...from,
        where: {
          ...band,
          chapter: { goalSkills: { some: { skill: { mainMode: "spokenInteraction" } } } },
        },
      })
    : null;

  return spoken ?? findChapterStart({ ...from, where: band });
}
