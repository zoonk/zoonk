"use client";

import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { createContext, use, useCallback, useState } from "react";

type Answer = { status: string };
type WithSecondStep = <Result extends Answer>(act: () => Promise<Result>) => Promise<Result>;

const SecondStepContext = createContext<WithSecondStep | null>(null);

const sheet = createOnDemand(() => import("./second-step-sheet"));

/** Asks whoever is signed in to confirm it's them, over whatever screen they're on. */
export function SecondStepProvider({ children }: { children: React.ReactNode }) {
  const [asking, setAsking] = useState<{ settle: (isPast: boolean) => void } | null>(null);
  const loaded = sheet.useModule({ enabled: asking !== null });

  const confirm = useCallback(async (): Promise<boolean> => {
    const isPast = await new Promise<boolean>((settle) => {
      setAsking({ settle });
    });

    setAsking(null);
    return isPast;
  }, []);

  const withSecondStep = useCallback<WithSecondStep>(
    async (act) => {
      const answer = await act();
      const isPast = answer.status === "secondStepNeeded" && (await confirm());
      return isPast ? act() : answer;
    },
    [confirm],
  );

  return (
    <SecondStepContext value={withSecondStep}>
      {children}
      {asking && loaded && (
        <loaded.SecondStepSheet
          onClose={() => asking.settle(false)}
          onPassed={() => asking.settle(true)}
        />
      )}
    </SecondStepContext>
  );
}

/**
 * Runs a school's action, and when it answers `secondStepNeeded` asks for the person's passkey or an
 * emailed code and runs it again, with nothing typed twice. Someone who closes the question gets that same
 * answer back: they changed their mind, so say nothing.
 */
export function useSecondStep(): WithSecondStep {
  const withSecondStep = use(SecondStepContext);

  if (!withSecondStep) {
    throw new Error("useSecondStep needs SchoolProviders around it.");
  }

  return withSecondStep;
}
