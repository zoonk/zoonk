import {
  type PathSyllabusView,
  type SyllabusChapter,
  type SyllabusView,
} from "@zoonk/core/view-models/syllabus/syllabus-contract";

type PathChapter = PathSyllabusView["subjects"][number]["chapters"][number];

function serializeChapters(path: PathChapter[], previous?: SyllabusChapter[]) {
  return path.map((chapter) => {
    const saved = previous?.find((row) =>
      chapter.chapterId ? row.chapterId === chapter.chapterId : row.skillId === chapter.skillId,
    );

    return { ...chapter, nextDate: saved?.nextDate ?? null };
  });
}

export function serializePathSyllabus(path: PathSyllabusView, previous?: SyllabusView) {
  const subjects = new Map(previous?.subjects.map((subject) => [subject.key, subject]));

  return {
    ...path,
    subjects: path.subjects.map((subject) => {
      const saved = subjects.get(subject.key);
      const topics = new Map(saved?.topics.map((topic) => [topic.name, topic]));

      return {
        ...subject,
        chapters: serializeChapters(subject.chapters, saved?.chapters),
        leftOut: saved?.leftOut ?? [],
        nextDate: saved?.nextDate ?? null,
        topics: subject.topics.map((topic) => {
          const prior = topics.get(topic.name);

          return {
            ...topic,
            chapters: serializeChapters(topic.chapters, prior?.chapters),
            nextDate: prior?.nextDate ?? null,
          };
        }),
      };
    }),
  };
}
