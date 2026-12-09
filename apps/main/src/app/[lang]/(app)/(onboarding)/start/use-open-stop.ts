"use client";

import { useRouter } from "@/i18n/navigation";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { answerHere, openingHere } from "@/lib/session/tap-answer";
import { getSessionHref, useGoToStudyDestination } from "@/lib/session/use-study-navigation";
import { type OpenStop } from "@zoonk/learn/onboarding/onboarding-actions";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { startStopAction } from "./start-stop-action";

export function useOpenStop(userId: string): OpenStop {
  const router = useRouter();
  const go = useGoToStudyDestination();

  return async ({ goalId, setId, stopKey }) => {
    const here = openingHere(userId);

    const answered = await answerHere(
      noteAppWrite(startStopAction({ goalId, setId, stopKey, timeZone: getLocalTimeZone() })),
      here,
    );

    if (typeof answered === "string") {
      return answered === "left";
    }

    const { answer } = answered;

    if (answer.status === "started") {
      return go(answer.opening, { here });
    }

    if (answer.status === "notStarted") {
      const generationId = answer.generationId ?? undefined;
      router.push(getSessionHref({ generationId, goalId, limit: null }));
      return true;
    }

    return false;
  };
}
