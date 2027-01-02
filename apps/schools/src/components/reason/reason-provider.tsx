"use client";

import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { createContext, use, useCallback, useState } from "react";
import { useSecondStep } from "../second-step/second-step-provider";

type Answer = { reason?: string; status: string };

/** Sends a change, with the reason once one was given. */
type Send<Result extends Answer> = (why?: string) => Promise<Result>;
export type WithReason = <Result extends Answer>(send: Send<Result>) => Promise<Result>;

const ReasonContext = createContext<WithReason | null>(null);

const sheet = createOnDemand(() => import("./reason-sheet"));

export function isWhyNeeded({ reason, status }: Answer): boolean {
  return status === "refused" && reason === "whyNeeded";
}

/** Asks whoever changes something in a closed term why, over whatever screen they're on. */
export function ReasonProvider({ children }: { children: React.ReactNode }) {
  const withSecondStep = useSecondStep();
  const [asking, setAsking] = useState<{ settle: (why: string | null) => void } | null>(null);
  const loaded = sheet.useModule({ enabled: asking !== null });

  const askWhy = useCallback(async (): Promise<string | null> => {
    const why = await new Promise<string | null>((settle) => {
      setAsking({ settle });
    });

    setAsking(null);
    return why;
  }, []);

  const withReason = useCallback<WithReason>(
    async (send) => {
      const answer = await withSecondStep(() => send());
      const why = isWhyNeeded(answer) ? await askWhy() : null;
      return why ? withSecondStep(() => send(why)) : answer;
    },
    [askWhy, withSecondStep],
  );

  return (
    <ReasonContext value={withReason}>
      {children}
      {asking && loaded && (
        <loaded.ReasonSheet onClose={() => asking.settle(null)} onGiven={asking.settle} />
      )}
    </ReasonContext>
  );
}

/**
 * Runs a school's change, and when it would move something in a closed term asks why and runs it again with
 * that, second step included. Someone who closes the question gets the refusal back: say nothing.
 */
export function useReason(): WithReason {
  const withReason = use(ReasonContext);

  if (!withReason) {
    throw new Error("useReason needs SchoolProviders around it.");
  }

  return withReason;
}
