"use client";

import {
  type LanguageConversationObjectiveCheckInput,
  type LanguageConversationView,
  type LanguageConversationObjectiveCheck as ObjectiveCheck,
} from "@zoonk/core/language/conversations/conversation-contract";
import { type ConversationTurn } from "@zoonk/core/live-calls/conversation-turn-contract";
import { useCallback, useMemo, useRef, useState } from "react";

/** What a check found, for the transcript as it was at `snapshotAt`. */
export type ObjectiveCheckResult = { allMet?: boolean; goodbye: boolean; snapshotAt: number };

type CheckObjectives = (turns: ConversationTurn[]) => Promise<ObjectiveCheck | null>;

const skipObjectiveChecks = () => Promise.resolve(null);

function useObjectiveChecks({
  checkObjectives,
  getTurns,
  metBefore,
  onChecked,
}: {
  checkObjectives: CheckObjectives;
  getTurns: () => ConversationTurn[];
  metBefore: string[];
  onChecked: (check: ObjectiveCheck & { snapshotAt: number }) => void;
}) {
  const [metLabels, setMetLabels] = useState(metBefore);

  const met = useRef(metLabels);
  const running = useRef(false);
  const unread = useRef(false);
  const waiting = useRef(false);

  const check = useCallback(async () => {
    const snapshotAt = Date.now();
    unread.current = false;
    waiting.current = false;
    const found = await checkObjectives(getTurns()).catch(() => null);

    if (found) {
      if (found.objectivesMet && found.objectivesMet.length > met.current.length) {
        met.current = found.objectivesMet;
        setMetLabels(found.objectivesMet);
      }

      onChecked({
        ...found,
        ...(found.objectivesMet && { objectivesMet: met.current }),
        snapshotAt,
      });
    }
  }, [checkObjectives, getTurns, onChecked]);

  const onLearnerWords = useCallback(() => {
    unread.current = true;
  }, []);

  /** Checks an exchange once the character answered it; one check at a time, the latest last. */
  const onTurnEnded = useCallback(async () => {
    waiting.current = unread.current;

    if (running.current) {
      return;
    }

    running.current = true;

    while (waiting.current) {
      // oxlint-disable-next-line no-await-in-loop -- Each check reads what the one before left unread.
      await check();
    }

    running.current = false;
  }, [check]);

  return { metLabels, onLearnerWords, onTurnEnded };
}

export function useCallObjectives({
  checkObjectives,
  conversation,
  getConnectionId,
  getTurns,
  metBefore,
  onResult,
}: {
  checkObjectives: (
    input: LanguageConversationObjectiveCheckInput,
  ) => Promise<ObjectiveCheck | null>;
  conversation: LanguageConversationView;
  getConnectionId: () => string | null;
  getTurns: () => ConversationTurn[];
  metBefore: string[];
  onResult: (result: ObjectiveCheckResult) => void;
}) {
  const labels = useMemo(() => conversation.objectives?.map((item) => item.label), [conversation]);

  const onChecked = useCallback(
    ({ goodbye, objectivesMet, snapshotAt }: ObjectiveCheck & { snapshotAt: number }) =>
      onResult({
        ...(labels && {
          allMet: labels.length > 0 && labels.every((label) => objectivesMet?.includes(label)),
        }),
        goodbye,
        snapshotAt,
      }),
    [labels, onResult],
  );

  const checkConnection = useCallback(
    (turns: ConversationTurn[]) => {
      const connectionId = getConnectionId();
      return connectionId ? checkObjectives({ connectionId, turns }) : Promise.resolve(null);
    },
    [checkObjectives, getConnectionId],
  );

  const check = conversation.examTask ? skipObjectiveChecks : checkConnection;
  return useObjectiveChecks({ checkObjectives: check, getTurns, metBefore, onChecked });
}
