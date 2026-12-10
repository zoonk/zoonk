import { type GenerationFailure, type GenerationWorkflow } from "@/data/ai/get-generation-failures";
import { type ProvenanceTable } from "@/data/ai/list-provenance-counts";

export const provenanceTableLabels: Record<ProvenanceTable, string> = {
  answerExplanations: "Answer explanations",
  chapters: "Chapters",
  items: "Practice questions",
  lessons: "Lessons",
  mediaAssets: "Pictures and clips",
  memoryFacts: "Memory facts",
  planChanges: "Plan changes",
  skills: "Skills",
  sourceChangeNotices: "Source change notices",
  stepVariants: "Lesson screen variants",
  steps: "Lesson screens",
};

export const generationWorkflowLabels: Record<GenerationWorkflow, string> = {
  chapterOutline: "Chapter outline",
  courseOutline: "Course outline",
  lessonContent: "Lesson screens",
  lessonQuestion: "Buddy answer",
  lessonSpec: "Lesson plan",
};

/** The page each kind lives on, whose sidebar icon its rows wear. */
export const generationWorkflowPages: Record<GenerationWorkflow, string> = {
  chapterOutline: "/courses",
  courseOutline: "/courses",
  lessonContent: "/lessons",
  lessonQuestion: "/questions",
  lessonSpec: "/lessons",
};

type FailureHrefBuilder = (failure: GenerationFailure) => string | null;

function toParentCourseHref(failure: GenerationFailure): string | null {
  return failure.parentId ? `/courses/${failure.parentId}` : null;
}

/** Chapters have no admin page, so their failures link to the course they belong to. */
const failureHrefBuilders: Record<GenerationWorkflow, FailureHrefBuilder> = {
  chapterOutline: toParentCourseHref,
  courseOutline: (failure) => `/courses/${failure.id}`,
  lessonContent: (failure) => `/lessons/${failure.id}`,
  lessonQuestion: (failure) => `/questions/${failure.id}`,
  lessonSpec: (failure) => `/lessons/${failure.id}`,
};

export function getGenerationFailureHref(failure: GenerationFailure): string | null {
  return failureHrefBuilders[failure.workflow](failure);
}
