import { type LessonSpecParams } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type CheckLessonQualityParams } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import fixtures from "./practice-walks.json";

type Walk = {
  expectations: string;
  id: string;
  input: Pick<
    LessonSpecParams,
    | "chapterTitle"
    | "courseTitle"
    | "country"
    | "language"
    | "lessonCanDo"
    | "lessonDescription"
    | "lessonTitle"
    | "level"
    | "skills"
  >;
  lesson: CheckLessonQualityParams["lesson"];
  plannerTemplates?: string[];
  question: "work" | "grading";
  spec: LessonSpec;
  templates: string[];
};

export const PRACTICE_WALKS = fixtures as Walk[];

type PracticePlan = Pick<
  Walk,
  "expectations" | "id" | "input" | "spec" | "templates" | "plannerTemplates"
>;

export const PRACTICE_PLANS: PracticePlan[] = PRACTICE_WALKS;
