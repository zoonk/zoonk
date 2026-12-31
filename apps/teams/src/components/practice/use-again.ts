"use client";

import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { goBackAction, startCallAction, startChatAction } from "./practice-actions";
import { trySituationAction } from "./try-actions";
import { type PracticeAnswer, usePracticeAction } from "./use-practice-action";
import { useStartCall } from "./use-start-call";

/** The ways to have the same conversation once more, by phone or by chat as it was. */
export function useAgain({
  company,
  practice: { channel, lines, situationId, tryOf, workId },
  runId,
}: {
  company: string;
  practice: SeenPractice;
  runId: string;
}) {
  const isCall = channel === "phone";
  const byChat = usePracticeAction();
  const byPhone = useStartCall();
  const { isBusy, run } = isCall ? byPhone : byChat;
  const first = lines.find(({ side }) => side === "person")?.position;

  const goBack = (position: number) => run(() => goBackAction({ company, position, runId }));

  // One of their own has no page to start from, so it goes back to its first line.
  const start = (isHard: boolean) =>
    run(async (): Promise<PracticeAnswer> => {
      if (situationId) {
        const open = isCall ? startCallAction : startChatAction;
        return open({ company, isHard, situationId, workId });
      }

      if (tryOf) {
        const channelOfTry = isCall ? "phone" : "chat";
        const sent = { channel: channelOfTry, company, isHard, situationId: tryOf } as const;
        const tried = await trySituationAction(sent);
        return tried.status === "ready" ? tried.data : { isFailed: true };
      }

      return first === undefined
        ? { isFailed: true }
        : goBackAction({ company, position: first, runId });
    });

  return { canBeHarder: Boolean(situationId ?? tryOf), goBack, isBusy, start };
}
