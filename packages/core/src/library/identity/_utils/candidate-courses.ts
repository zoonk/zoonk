type ChapterCourses = {
  homeCourse: { title: string } | null;
  courses: { course: { title: string } }[];
};

export const CHAPTER_COURSES_QUERY = {
  columns: {},
  orderBy: { createdAt: "asc" },
  with: {
    chapter: {
      columns: {},
      with: {
        courses: {
          columns: {},
          orderBy: { createdAt: "asc" },
          with: { course: { columns: { title: true } } },
        },
        homeCourse: { columns: { title: true } },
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
