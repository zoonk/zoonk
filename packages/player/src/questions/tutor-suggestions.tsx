"use client";

import { TUTOR_SUGGESTION_CLASS } from "@zoonk/learn/conversation/tutor-composer";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useQuestionLimit } from "./lesson-question-errors";
import { useLessonQuestionController } from "./lesson-question-provider";
import { type OfferedSuggestion } from "./lesson-question-state";

/** A question on its way, or lost and sent again before anything new, leaves a suggestion nothing to do. */
export function useOffersSuggestions(): boolean {
  const { state, unresolvedQuestion } = useLessonQuestionController();
  return state.creating === null && unresolvedQuestion === null;
}

export function TutorSuggestions({
  className,
  onSelect,
  suggestions,
}: {
  className?: string;
  onSelect: (suggestion: OfferedSuggestion) => void;
  suggestions: readonly OfferedSuggestion[];
}) {
  const t = useExtracted();
  const limited = useQuestionLimit(useLessonQuestionController().state) !== null;

  if (suggestions.length === 0) {
    return null;
  }

  return (
    <ul aria-label={t("Suggested questions")} className={cn("flex flex-wrap gap-2", className)}>
      {suggestions.map((suggestion) => (
        <li className="min-w-0" key={suggestion.question}>
          <Button
            className={TUTOR_SUGGESTION_CLASS}
            disabled={limited}
            focusableWhenDisabled
            onClick={() => onSelect(suggestion)}
            type="button"
            variant="outline"
          >
            {suggestion.question}
          </Button>
        </li>
      ))}
    </ul>
  );
}
