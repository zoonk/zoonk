"use client";

import { type requestBrandAction } from "@zoonk/core/brands/approvals/request-brand-action";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useState, useTransition } from "react";

type Answer = Awaited<ReturnType<typeof requestBrandAction>>;

/** Why it can't be done now, or can't be done by this person. */
function useProblemWords() {
  const t = useExtracted();

  return (answer: Exclude<Answer, { status: "approvalNeeded" }>): string => {
    if (answer.status === "forbidden") {
      return t("Only an owner or an admin can do this.");
    }

    if (answer.status !== "refused") {
      return t("That didn’t work. Try again.");
    }

    return {
      alreadyMember: t("They’re already on the team."),
      alreadySubscribed: t("You’re already subscribed."),
      gone: t("This changed since you opened the page. Reload it and try again."),
      languageAdded: t("Your page is already in this language."),
      lastOwner: t("Make someone else an owner first."),
      unavailable: t("Subscribing isn’t open yet. Try again soon."),
    }[answer.problem];
  };
}

/**
 * Asks to do something a session alone can't, then opens the page on zoonk.com where the person
 * approves it with a passkey. That page brings them back.
 */
export function useProtectedAction() {
  const t = useExtracted();
  const toWords = useProblemWords();
  const [asking, startTransition] = useTransition();
  const [leaving, setLeaving] = useState(false);

  // A browser that comes back with its own back button shows the page as it was left.
  useEffect(() => {
    const show = () => setLeaving(false);
    globalThis.addEventListener("pageshow", show);
    return () => globalThis.removeEventListener("pageshow", show);
  }, []);

  function ask(request: () => Promise<Answer>) {
    startTransition(async () => {
      const { data: answer } = await safeAsync(request);

      if (answer?.status !== "approvalNeeded") {
        showErrorToast(answer ? toWords(answer) : t("That didn’t work. Try again."));
        return;
      }

      setLeaving(true);
      globalThis.location.assign(answer.url);
    });
  }

  return { ask, pending: asking || leaving };
}
