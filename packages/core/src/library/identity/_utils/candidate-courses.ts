type ChapterCourses = {
  homeCourse: { title: string } | null;
  courses: { course: { title: string } }[];
};

export const CHAPTER_COURSES_SELECT = {
  orderBy: { createdAt: "asc" },
  select: {
    chapter: {
      select: {
        courses: { orderBy: { createdAt: "asc" }, select: { course: { select: { title: true } } } },
        homeCourse: { select: { title: true } },
      },
    },
  },
} as const;

function unique(titles: readonly (string | undefined)[]): string[] {
  return [...new Set(titles.filter((title): title is string => Boolean(title)))];
}

export function listChapterCourses(chapter: ChapterCourses): string[] {
  return unique([
    chapter.homeCourse?.title,
    ...chapter.courses.map((placement) => placement.course.title),
  ]);
}

export function listChaptersCourses(item: { chapters: { chapter: ChapterCourses }[] }): string[] {
  return unique(item.chapters.flatMap((entry) => listChapterCourses(entry.chapter)));
}
