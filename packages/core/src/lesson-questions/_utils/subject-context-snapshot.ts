import "server-only";
import { type SubjectScopeContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { type PathSyllabusView } from "../../view-models/syllabus/syllabus-contract";

export function buildSubjectContextSnapshot({
  language,
  syllabusSubject,
}: {
  language: string;
  syllabusSubject: PathSyllabusView["subjects"][number];
}): SubjectScopeContext {
  return {
    chapters: syllabusSubject.chapters.map((chapter) => ({
      lessonsDone: chapter.lessonsDone - (chapter.lessonsKnown ?? 0),
      lessonsKnown: chapter.lessonsKnown ?? 0,
      lessonsTotal: chapter.lessonsTotal,
      state: chapter.known ? "testedOut" : chapter.state,
      title: chapter.title,
    })),
    language,
    scope: { kind: "subject" },
    subject: {
      lessonsDone: syllabusSubject.lessonsDone,
      lessonsKnown: syllabusSubject.lessonsKnown,
      lessonsTotal: syllabusSubject.lessonsTotal,
      name: syllabusSubject.name,
      notPlannedReason: syllabusSubject.notPlannedReason,
      questions: syllabusSubject.questions,
      source: syllabusSubject.source,
    },
    topics: syllabusSubject.topics.map((topic) => ({
      name: topic.name,
      notPlannedReason: topic.notPlannedReason,
      status: topic.status,
    })),
    version: 1,
  };
}
