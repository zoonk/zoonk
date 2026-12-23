"use client";

import {
  type LanguageConversationObjectiveCheck,
  type LanguageConversationObjectiveCheckInput,
  type LanguageConversationView,
} from "@zoonk/core/language/conversations/conversation-contract";
import { useCallback, useMemo, useRef, useState } from "react";

function getMetLabels(conversation: LanguageConversationView): string[] {
  return (conversation.objectives ?? [])
    .filter((objective) => objective.met)
    .map((objective) => objective.label);
}

/**
 * The parts of an exam a call has met, whichever of its connections met them, and the check of each
 * exchange that says so. An exam task is graded once the call ends, so nothing checks it on the way.
 */
export function useCallGoals({
  checkObjectives,
  conversation,
}: {
  checkObjectives: (
    input: LanguageConversationObjectiveCheckInput,
  ) => Promise<LanguageConversationObjectiveCheck | null>;
  conversation: LanguageConversationView;
}) {
  const [metLabels, setMetLabels] = useState(() => getMetLabels(conversation));
  const met = useRef(metLabels);
  const labels = useMemo(() => conversation.objectives?.map((item) => item.label), [conversation]);

  const check = useCallback(
    async (input: LanguageConversationObjectiveCheckInput) => {
      const found = await checkObjectives(input);

      if (!found) {
        return null;
      }

      const { goodbye, objectivesMet } = found;

      if (objectivesMet && objectivesMet.length > met.current.length) {
        met.current = objectivesMet;
        setMetLabels(objectivesMet);
      }

      if (!labels) {
        return { goodbye };
      }

      const allMet =
        objectivesMet !== undefined &&
        labels.length > 0 &&
        labels.every((label) => met.current.includes(label));

      return { allMet, goodbye };
    },
    [checkObjectives, labels],
  );

  return { checkExchange: conversation.examTask ? undefined : check, metLabels };
}
