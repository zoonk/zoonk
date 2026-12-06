"use client";

import { type LessonTutorSuggestion } from "@zoonk/core/lesson-questions/contract";
import { useExtracted } from "next-intl";
import { type CallSuggestion, useCallSubject } from "./call-subject";
import { type LessonQuestionContext } from "./lesson-question-context";
import { type OfferedSuggestion } from "./lesson-question-state";

function toOffered(suggestions: readonly LessonTutorSuggestion[]): OfferedSuggestion[] {
  return suggestions.map(({ id, label }) => ({ question: label, suggestion: id }));
}

function useCallQuestion() {
  const t = useExtracted();

  return (suggestion: CallSuggestion): string => {
    switch (suggestion.kind) {
      case "approach":
        return t("How could I approach this situation?");
      case "estimate":
        return t("Why did I get this estimate?");
      case "missedGoal":
        return t({
          description:
            "A question the learner can send their study buddy after a call where they didn't say everything the call's goals asked for.",
          message: "Why didn't I get every goal across?",
        });
      case "otherWay":
        return t({
          description:
            "A question the learner can send their study buddy after a call; 'it' is the phrase the call's review suggests saying better.",
          message: "How else could I say it?",
        });
      case "practiceFirst":
        return t("What should I practice first?");
      case "practiceNext":
        return t("What should I practice next?");
      case "word":
        return t({
          description:
            "A question the learner can send their study buddy after a call; {word} is a word they said, in the language they're learning.",
          message: "How do I say “{word}”?",
          values: { word: suggestion.word },
        });
      default:
        return suggestion satisfies never;
    }
  };
}

export function useTutorSuggestions({
  context,
  lessonSuggestions,
}: {
  context: LessonQuestionContext;
  lessonSuggestions: readonly LessonTutorSuggestion[];
}): OfferedSuggestion[] {
  const t = useExtracted();
  const call = useCallSubject();
  const callQuestion = useCallQuestion();

  switch (context.kind) {
    case "answer":
      return [
        { question: t("Walk me through this answer") },
        ...toOffered(lessonSuggestions.filter(({ id }) => id === "simpler")),
      ];
    case "call":
      return call.suggestions.map((suggestion) => ({ question: callQuestion(suggestion) }));
    case "chapter":
      return [{ question: t("What will I be able to do after this chapter?") }];
    case "lesson":
    case "step":
      return toOffered(lessonSuggestions);
    case "mock":
      return [
        { question: t("What should I practice first?") },
        { question: t("Why did I miss these questions?") },
      ];
    case "plan":
      return [
        { question: t("Why am I studying this today?") },
        { question: t("What comes next?") },
      ];
    case "subject":
      return [
        { question: t("What's left to study here?") },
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
