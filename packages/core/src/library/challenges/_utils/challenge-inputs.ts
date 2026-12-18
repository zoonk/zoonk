import "server-only";
import { type ChallengeCaseParams } from "@zoonk/ai/tasks/challenge/challenge-schema";
import { type Course, type Lesson } from "@zoonk/db";
import { type ChallengeLessonSpec, getChallengeVariant } from "../challenge-lesson-spec";

export type ChallengeCaseInputs = Omit<
  ChallengeCaseParams,
  "analytics" | "model" | "problems" | "speed"
>;

type ChallengeLesson = Pick<Lesson, "language" | "level" | "title"> & {
  homeChapter: {
    description: string | null;
    homeCourse: Pick<Course, "audience" | "country" | "title"> | null;
    title: string;
  } | null;
};

export function toChallengeCaseInputs({
  lesson,
  spec,
}: {
  lesson: ChallengeLesson;
  spec: ChallengeLessonSpec;
}): ChallengeCaseInputs {
  const chapter = lesson.homeChapter;

  return {
    chapterDescription: chapter?.description ?? null,
    chapterTitle: chapter?.title ?? lesson.title,
    country: chapter?.homeCourse?.country ?? null,
    courseTitle: chapter?.homeCourse?.title ?? chapter?.title ?? lesson.title,
    language: lesson.language,
    level: lesson.level,
    practitioner: chapter?.homeCourse?.audience === "practitioner",
    skills: spec.skills,
    variant: getChallengeVariant(lesson.level),
  };
}
