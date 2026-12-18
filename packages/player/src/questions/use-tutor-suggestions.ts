"use client";

import { type LessonTutorSuggestion } from "@zoonk/core/lesson-questions/contract";
import { useExtracted } from "next-intl";
import { type LessonTutorConfig } from "../lesson/tutor/lesson-tutor-context";
import { type LessonQuestionContext } from "./lesson-question-context";
import { type OfferedSuggestion } from "./lesson-question-state";

function toOffered(
  suggestions: readonly LessonTutorSuggestion[],
  learned: string | null = null,
): OfferedSuggestion[] {
  return suggestions.map(({ id, label }) =>
    id === "comparison" && learned ? { question: learned } : { question: label, suggestion: id },
  );
}

export function useTutorSuggestions({
  prompts,
  context,
  learned = null,
  lessonSuggestions,
  suggestionsOnly = false,
}: {
  /** The learner's own kind of question, in the comparison's place. */
  learned?: string | null;
  /** Sent as the learner's own question, so it's answered for their goal and never shared. */
  prompts?: LessonTutorConfig["prompts"];
  context: LessonQuestionContext;
  lessonSuggestions: readonly LessonTutorSuggestion[];
  suggestionsOnly?: boolean;
}): OfferedSuggestion[] {
  const t = useExtracted();

  if (suggestionsOnly) {
    return toOffered(lessonSuggestions);
  }

  switch (context.kind) {
    case "answer":
      return [
        { question: prompts?.walkThrough ?? t("Walk me through this answer") },
        ...toOffered(lessonSuggestions.filter(({ id }) => id === "simpler")),
      ];
    case "call":
      return [];
    case "chapter":
      return [{ question: t("What will I be able to do after this chapter?") }];
    case "lesson":
    case "step":
      return [
        ...toOffered(lessonSuggestions, learned),
        ...(prompts?.why ? [{ question: prompts.why }] : []),
      ];
    case "mock":
      return [
        { question: t("What should I practice first?") },
        { question: t("Why did I miss these questions?") },
      ];
    case "plan":
      return [{ question: t("Why am I studying this?") }, { question: t("What comes next?") }];
    case "subject":
      return [
        { question: t("What’s left to study here?") },
        { question: t("Does my plan cover all of it?") },
      ];
    case "item":
      return [
        context.answered
          ? { question: t("Walk me through this answer") }
          : { question: t("What is this question asking?") },
        { question: t("What idea is this question about?") },
      ];
    default:
      return context satisfies never;
  }
}
