"use client";

import { StepPage } from "@/components/setup/step-page";
import { forgetRead } from "@/offline/kept-store";
import { endSessionForNextPerson, findPersonOnDevice } from "@zoonk/auth/client";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { announceAuthChange } from "@zoonk/learner-web/lib/auth/auth-change";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useState, useTransition } from "react";

/**
 * The adult signed in on this browser, here or only on Zoonk itself. `signedIn` is what this app knows.
 * Undefined until Zoonk answers.
 */
export function useAdultHere(signedIn: string | null) {
  const [adult, setAdult] = useState<string | null | undefined>(signedIn ?? undefined);

  useEffect(() => {
    const left = new AbortController();

    void findPersonOnDevice().then((name) => {
      if (!left.signal.aborted) {
        setAdult((known) => known ?? name);
      }
    });

    return () => left.abort();
  }, []);

  return { adult, onEnded: () => setAdult(null) };
}

export function useEndSession({ name, onEnded }: { name: string; onEnded: () => void }) {
  const t = useExtracted();
  const [isEnding, startTransition] = useTransition();

  function end() {
    startTransition(async () => {
      const { data: isEnded } = await safeAsync(endSessionForNextPerson);

      if (isEnded) {
        await safeAsync(forgetRead);
        announceAuthChange();
        onEnded();
      } else {
        showErrorToast(t("We couldn’t log {name} out. Try again.", { name }));
      }
    });
  }

  return { end, isEnding };
}

/** Keeps whoever is signed in here, or ends their session by the button whose words are `children`. */
export function StayOrLeaveBar({
  busy,
  children,
  onLeave,
}: {
  busy: boolean;
  children: React.ReactNode;
  onLeave: () => void;
}) {
  const t = useExtracted();

  return (
    <BottomBar>
      <BottomBarActions
        secondary={
          <LearnLink className={buttonVariants({ variant: "outline" })} href="/today">
            {t("Stay logged in")}
          </LearnLink>
        }
      >
        <EnterButton busy={busy} onClick={onLeave}>
          {children}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}

/** Whose session ends before a child signs in on this computer, and nobody's by surprise. */
export function AdultHere({ name, onEnded }: { name: string; onEnded: () => void }) {
  const t = useExtracted();
  const { end, isEnding } = useEndSession({ name, onEnded });

  return (
    <StepPage
      bar={
        <StayOrLeaveBar busy={isEnding} onLeave={end}>
          {t("Log out")}
        </StayOrLeaveBar>
      }
      title={t("Log {name} out so a student can log in?", { name })}
    />
  );
}
