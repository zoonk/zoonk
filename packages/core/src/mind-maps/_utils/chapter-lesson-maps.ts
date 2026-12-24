import "server-only";
import { type Lesson, type LibraryVisibility, prisma, related } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { getLibraryChapterCacheTag, getLibraryLessonCacheTag } from "../../cache/tags";
import { loadLessonIcons } from "../../lesson-player/_utils/lesson-marks";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import {
  type LessonMap,
  readPlayableLessonMap,
  readSavedLessonMap,
} from "../../library/lessons/lesson-map";

export type ChapterLessonMap = {
  lessonId: string;
  map: LessonMap;
  organizationId: string | null;
  ownerId: string | null;
  /** The lesson's number in its chapter. */
  position: number;
  title: string;
  visibility: LibraryVisibility;
};

type ChapterVersion = { chapterId: string; version: number };

const LESSON_MAP_COLUMNS = [
  "contentStatus",
  "id",
  "organizationId",
  "ownerId",
  "summary",
  "title",
  "visibility",
] as const satisfies readonly (keyof Lesson)[];

type PlacedLesson = { lesson: Pick<Lesson, (typeof LESSON_MAP_COLUMNS)[number]>; position: number };

function isWrittenMap({ lesson }: PlacedLesson): boolean {
  return lesson.contentStatus === "completed";
}

function findIconIds(lessons: readonly PlacedLesson[]): string[] {
  return lessons.flatMap(({ lesson }) =>
    (readSavedLessonMap(lesson.summary)?.ideas ?? []).flatMap((idea) => idea.iconId ?? []),
  );
}

function toChapterLessonMaps({
  icons,
  lessons,
}: {
  icons: ReadonlyMap<string, LessonIcon>;
  lessons: readonly PlacedLesson[];
}): ChapterLessonMap[] {
  return lessons.flatMap(({ lesson, position }) => {
    const map = readPlayableLessonMap({ icons, summary: lesson.summary });

    return map
      ? [
          {
            lessonId: lesson.id,
            map,
            organizationId: lesson.organizationId,
            ownerId: lesson.ownerId,
            position,
            title: lesson.title,
            visibility: lesson.visibility,
          },
        ]
      : [];
  });
}

async function readChapterLessonMaps({
  chapters,
}: {
  chapters: readonly ChapterVersion[];
}): Promise<Map<string, ChapterLessonMap[]>> {
  "use cache";
  cacheLife("catalog");

  const chapterIds = chapters.map((chapter) => chapter.chapterId);

  const placements = await prisma.orm.public.ChapterLesson.where((row) =>
    row.chapterId.in(chapterIds),
  )
    .orderBy((row) => row.position.asc())
    .select("chapterId")
    .include("lesson", (lesson) => lesson.select(...LESSON_MAP_COLUMNS))
    .all();

  const grouped = Map.groupBy(placements, (placement) => placement.chapterId);

  const placed = chapterIds.map((chapterId) => ({
    chapterId,
    lessons: (grouped.get(chapterId) ?? []).map(({ lesson }, index) => ({
      lesson: related(lesson),
      position: index + 1,
    })),
  }));

  // Next keeps only the first 128 tags of one call, so each chapter tags its own lessons.
  for (const { chapterId, lessons } of placed) {
    cacheTag(getLibraryChapterCacheTag(chapterId));
    cacheTag(...lessons.map(({ lesson }) => getLibraryLessonCacheTag(lesson.id)));
  }

  const written = placed.map(({ chapterId, lessons }) => ({
    chapterId,
    lessons: lessons.filter((lesson) => isWrittenMap(lesson)),
  }));

  const icons = await loadLessonIcons(written.flatMap(({ lessons }) => findIconIds(lessons)));

  return new Map(
    written.map(({ chapterId, lessons }) => [chapterId, toChapterLessonMaps({ icons, lessons })]),
  );
}

/** Each app has its own cache and the API writes lessons, so a fresh key sees its writes. */
async function findChapterVersions(chapterIds: readonly string[]): Promise<ChapterVersion[]> {
  const placements = await prisma.orm.public.ChapterLesson.where((chapterLesson) =>
    chapterLesson.chapterId.in([...chapterIds]),
  )
    .select("chapterId")
    .include("lesson", (lesson) => lesson.select("updatedAt"))
    .all();

  const versions = placements.reduce(
    (latest, { chapterId, lesson }) =>
      latest.set(
        chapterId,
        Math.max(latest.get(chapterId) ?? 0, related(lesson).updatedAt.getTime()),
      ),
    new Map<string, number>(),
  );

  return chapterIds.map((chapterId) => ({ chapterId, version: versions.get(chapterId) ?? 0 }));
}

/**
 * Shared content, before any viewer's filter: each chapter's written lessons whose published map
 * reads (never a staged one), in chapter order, with their icons. Maps written before ideas had
 * labels are included. The lesson-map counts, saves and the Saved tab read this too, so they match what
 * opens.
 */
export async function getChapterLessonMaps(
  chapterIds: readonly string[],
): Promise<Map<string, ChapterLessonMap[]>> {
  if (chapterIds.length === 0) {
    return new Map();
  }

  return readChapterLessonMaps({ chapters: await findChapterVersions(chapterIds) });
}
