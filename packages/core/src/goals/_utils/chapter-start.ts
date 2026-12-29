import { type Filter, type TransactionClient, asc, db, type tables } from "@zoonk/db";
import { toSlug } from "@zoonk/utils/string";
import "server-only";
import { type LanguageStart } from "../../language/aims/language-aims";
import { AIM_BANDS } from "../../language/aims/language-bands";
import { listFinishedLessonIds } from "../../lesson-player/_utils/lesson-runs";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { getDefaultLessonMinutes } from "../../library/lessons/lesson-minutes";

export function openingChapters({
  userId,
  where,
}: {
  userId: string | null;
  where: Filter<"courseChapters">;
}) {
  return {
    orderBy: (row: typeof tables.courseChapters) => [asc(row.level), asc(row.position)],
    where: { AND: [{ chapter: libraryRowsVisibleTo(userId) }, where] },
  };
}

/** Null when that chapter isn't outlined: a later one never stands in for the course's start. */
export async function findChapterStart({
  client = db,
  organizationId,
  skipFinished = false,
  userId,
  where,
}: {
  client?: TransactionClient;
  organizationId?: string | null;
  skipFinished?: boolean;
  userId: string;
  where: Filter<"courseChapters">;
}) {
  const visible = libraryRowsVisibleTo(userId);

  const placement = await client.query.courseChapters.findFirst({
    ...openingChapters({ userId, where }),
    columns: { area: true, level: true },
    with: {
      chapter: {
        columns: { outlineStatus: true },
        with: {
          goalSkills: {
            columns: {},
            orderBy: { createdAt: "asc" },
            where: { skill: visible },
            with: { skill: { columns: { description: true, id: true, name: true } } },
          },
          lessons: {
            columns: {},
            orderBy: { position: "asc" },
            where: { lesson: { ...visible, setAsideAt: { isNull: true } } },
            with: {
              lesson: {
                columns: {
                  estimatedMinutes: true,
                  id: true,
                  identityKey: true,
                  targetLanguage: true,
                  title: true,
                },
                with: { skills: { columns: { skillId: true } } },
              },
            },
          },
        },
      },
    },
  });

  if (placement?.chapter.outlineStatus !== "completed") {
    return null;
  }

  const { area, chapter, level } = placement;
  const lessons = chapter.lessons.map((entry) => entry.lesson);

  const finished = skipFinished
    ? await listFinishedLessonIds({
        client,
        lessonIds: lessons.map((lesson) => lesson.id),
        organizationId,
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

type OpeningSearch = Omit<Parameters<typeof findChapterStart>[0], "where"> & { courseId: string };

/** The band's chapters a learner who starts at A2 studies, as `isBelowStart` leaves them. */
async function chaptersFromA2({
  client = db,
  courseId,
  userId,
}: OpeningSearch): Promise<Filter<"courseChapters">> {
  const band = { courseId, level: AIM_BANDS.A2 };

  const first = await client.query.courseChapters.findFirst({
    ...openingChapters({ userId, where: band }),
    columns: { chapterId: true },
  });

  return {
    ...band,
    ...(first && { chapterId: { ne: first.chapterId } }),
    NOT: { chapter: { goalSkills: { skill: { cefrLevel: "A1" } } } },
  };
}

/** A language opens where its plan starts, on the first chapter learners talk through. */
export async function findLanguageOpening({
  start,
  ...search
}: OpeningSearch & { start: LanguageStart }) {
  const { courseId, ...from } = search;

  const band: Filter<"courseChapters"> =
    start === "A2" ? await chaptersFromA2(search) : { courseId, level: AIM_BANDS[start] };

  const spoken = { chapter: { goalSkills: { skill: { mainMode: "spokenInteraction" } } } } as const;

  return (
    (await findChapterStart({ ...from, where: { AND: [band, spoken] } })) ??
    findChapterStart({ ...from, where: band })
  );
}
