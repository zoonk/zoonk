import {
  type CourseLevel,
  type Filter,
  type TransactionClient,
  and,
  prisma,
  related,
} from "@zoonk/db";
import { toSlug } from "@zoonk/utils/string";
import "server-only";
import { listFinishedLessonIds } from "../../lesson-player/_utils/lesson-runs";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { getDefaultLessonMinutes } from "../../library/lessons/lesson-minutes";

/** Null when that chapter isn't outlined: a later one never stands in for the course's start. */
export async function findChapterStart({
  client = prisma,
  organizationId,
  skipFinished = false,
  userId,
  where,
}: {
  client?: TransactionClient;
  organizationId?: string | null;
  skipFinished?: boolean;
  userId: string | null;
  where: Filter<"CourseChapter">;
}) {
  const visible = libraryRowsVisibleTo(userId);

  const placement = await client.orm.public.CourseChapter.where((row) => row.chapter.some(visible))
    .where(where)
    .orderBy([(row) => row.level.asc(), (row) => row.position.asc()])
    .select("area", "level")
    .include("chapter", (chapters) =>
      chapters
        .select("outlineStatus")
        .include("goalSkills", (tags) =>
          tags
            .where((tag) => tag.skill.some(visible))
            .orderBy((tag) => tag.createdAt.asc())
            .select("skillId")
            .include("skill", (skills) => skills.select("description", "id", "name")),
        )
        .include("lessons", (entries) =>
          entries
            .where((entry) =>
              entry.lesson.some((lesson) => and(visible(lesson), lesson.setAsideAt.isNull())),
            )
            .orderBy((entry) => entry.position.asc())
            .select("lessonId")
            .include("lesson", (rows) =>
              rows
                .select("estimatedMinutes", "id", "identityKey", "targetLanguage", "title")
                .include("skills", (tags) => tags.select("skillId")),
            ),
        ),
    )
    .first();

  if (placement?.chapter?.outlineStatus !== "completed") {
    return null;
  }

  const { area, chapter, level } = placement;
  const lessons = chapter.lessons.map((entry) => related(entry.lesson));

  const finished =
    skipFinished && userId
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
  const tags = chapter.goalSkills.map((tag) => related(tag.skill));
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
  const band: Filter<"CourseChapter"> = (row) =>
    and(row.courseId.eq(courseId), row.level.eq(level));

  const spoken = isLanguage
    ? await findChapterStart({
        ...from,
        where: (row, tools) =>
          and(
            band(row, tools),
            row.chapter.some((chapter) =>
              chapter.goalSkills.some((tag) => tag.skill.some({ mainMode: "spokenInteraction" })),
            ),
          ),
      })
    : null;

  return spoken ?? findChapterStart({ ...from, where: band });
}
