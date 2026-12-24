import "server-only";
import {
  type Filter,
  type IdList,
  type IdValue,
  type TransactionClient,
  and,
  param,
  preparedRead,
  prisma,
} from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";

type InCourse = {
  courseId: IdValue;
  db: TransactionClient;
  skillIds: IdList;
  viewerId: IdValue | null;
};

const chaptersIn =
  ({ courseId, viewerId }: Pick<InCourse, "courseId" | "viewerId">): Filter<"Chapter"> =>
  (chapter) =>
    and(libraryRowsVisibleTo(viewerId)(chapter), chapter.courses.some({ courseId }));

function courseLessonSkills({ courseId, db, skillIds, viewerId }: InCourse) {
  const visible = libraryRowsVisibleTo(viewerId);

  return db.orm.public.LessonSkill.where((tag) =>
    and(
      tag.skillId.in(skillIds),
      tag.lesson.some((lesson) =>
        and(
          visible(lesson),
          lesson.chapters.some((entry) => entry.chapter.some(chaptersIn({ courseId, viewerId }))),
          lesson.setAsideAt.isNull(),
        ),
      ),
    ),
  )
    .select("skillId")
    .distinct("skillId");
}

function courseChapterSkills({ courseId, db, skillIds, viewerId }: InCourse) {
  return db.orm.public.ChapterSkill.where((tag) =>
    and(tag.chapter.some(chaptersIn({ courseId, viewerId })), tag.skillId.in(skillIds)),
  )
    .select("skillId")
    .distinct("skillId");
}

const COURSE_VALUES = {
  courseId: param.uuid,
  skillIds: param.uuids,
  viewerId: param.uuid,
} as const;

const readCourseLessonSkills = preparedRead(COURSE_VALUES, (values) =>
  courseLessonSkills({ ...values, db: prisma }).prepared.all(),
);

const readCourseChapterSkills = preparedRead(COURSE_VALUES, (values) =>
  courseChapterSkills({ ...values, db: prisma }).prepared.all(),
);

/** Which of these skills the course teaches, by a lesson or a chapter this person can open. */
export async function loadCourseSkills(
  {
    courseId,
    skillIds,
    viewerId,
  }: { courseId: string; skillIds: readonly string[]; viewerId: string | null },
  db: TransactionClient,
): Promise<string[]> {
  const [byLesson, byChapter] = await Promise.all(
    viewerId
      ? [
          readCourseLessonSkills({ courseId, skillIds, viewerId }, db),
          readCourseChapterSkills({ courseId, skillIds, viewerId }, db),
        ]
      : [
          courseLessonSkills({ courseId, db, skillIds, viewerId }).all(),
          courseChapterSkills({ courseId, db, skillIds, viewerId }).all(),
        ],
  );

  return [...new Set([...byLesson, ...byChapter].map((row) => row.skillId))];
}
