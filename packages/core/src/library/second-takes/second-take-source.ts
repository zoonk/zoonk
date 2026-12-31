import "server-only";
import { type Filter, asc, db } from "@zoonk/db";
import { type ContentOwner, LIBRARY_OWNER, sharedLessonsOf } from "../_utils/content-organization";
import { libraryRowsVisibleTo } from "../_utils/library-visibility";
import { readLessonMap } from "../lessons/lesson-map";
import { CURRENT_STEPS } from "../lessons/lesson-versions";
import { COURSE_PRODUCT_SELECT } from "../products/course-product";
import { isQuickLessonIdentityKey } from "../quick-lessons/quick-lesson-identity";
import { SECOND_TAKE_KEY_WHERE } from "./second-take-identity";

const WRITTEN = {
  contentStatus: "completed",
  steps: CURRENT_STEPS,
  summary: { isNotNull: true },
} satisfies Filter<"lessons">;

/**
 * The lesson a second take teaches again. A plan takes one that isn't written now
 * (`orUnwritten`) when no written one is left, such as after its lessons were reset: its outline
 * and its facts still say what it taught.
 */
export async function findSecondTakeSource({
  contentOwner = LIBRARY_OWNER,
  language,
  orUnwritten = false,
  ownerId,
  skillId,
}: {
  contentOwner?: ContentOwner;
  language: string;
  orUnwritten?: boolean;
  ownerId: string | null;
  skillId: string;
}) {
  const lessons = await db.query.lessons.findMany({
    columns: {
      canDo: true,
      contentStatus: true,
      description: true,
      homeChapterId: true,
      id: true,
      identityKey: true,
      level: true,
      spec: true,
      summary: true,
      targetLanguage: true,
      title: true,
    },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      AND: [ownerId ? libraryRowsVisibleTo(ownerId) : sharedLessonsOf(contentOwner)],
      NOT: SECOND_TAKE_KEY_WHERE,
      language,
      setAsideAt: { isNull: true },
      skills: { skillId },
      ...(!orUnwritten && WRITTEN),
    },
    with: {
      homeChapter: {
        columns: { title: true },
        with: {
          homeCourse: {
            columns: { audience: true, country: true, format: true, id: true, title: true },
            with: {
              ...COURSE_PRODUCT_SELECT.with,
              organization: { columns: { kind: true, name: true } },
            },
          },
        },
      },
    },
  });

  const mapped = lessons.map(({ summary, ...lesson }) => ({
    ...lesson,
    map: lesson.contentStatus === "completed" ? readLessonMap(summary) : null,
  }));

  const written = mapped.filter(({ map }) => map !== null);
  const usable = written.length > 0 || !orUnwritten ? written : mapped;
  const planned = usable.filter((lesson) => !isQuickLessonIdentityKey(lesson.identityKey));

  // One second take serves everyone on the skill, so an exam's lesson on a language comes last.
  return (
    planned.find(
      ({ homeChapter, targetLanguage }) =>
        !targetLanguage || homeChapter?.homeCourse?.format === "language",
    ) ??
    planned[0] ??
    usable[0] ??
    null
  );
}
