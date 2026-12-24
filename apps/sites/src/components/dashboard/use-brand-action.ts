"use client";

import { brandAction } from "@/lib/dashboard/settings-actions";
import { type BrandActionInput } from "@zoonk/core/brands/approvals/brand-actions";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { useTransition } from "react";

type Answer = Awaited<ReturnType<typeof brandAction>>;

/** Why it can't be done now, or can't be done by this person. */
function useProblemWords() {
  const t = useExtracted();

  return (answer: Exclude<Answer, { status: "done" }> | null): string => {
    if (answer?.status === "forbidden") {
      return t("Only an owner or an admin can do this.");
    }

    if (answer?.status !== "refused") {
      return t("That didn’t work. Try again.");
    }

    return {
      addressRefused: t("This address can’t be used. Try another."),
      addressTaken: t("Someone else goes by this name. Try another."),
      addressesFull: t("This page has too many addresses. Write to hello@zoonk.com for another."),
      alreadyMember: t({
        description: "Why someone can't be invited. One person, whose gender we don't know.",
        message: "They’re already on the team.",
      }),
      alreadySubscribed: t("You’re already subscribed."),
      gone: t("This changed since you opened the page. Try again."),
      languageAdded: t("Your page is already in this language."),
      lastOwner: t("Make someone else an owner first."),
      tooManyAddresses: t("Too many tries. Try again in a while."),
      unavailable: t("Subscribing isn’t open yet. Try again soon."),
    }[answer.problem];
  };
}

/**
 * Does something for the company with one press, and the page shows what changed. A press that opens
 * another site (Stripe, or zoonk.com for a passkey) stays busy until that page answers.
 */
export function useBrandAction() {
  const toWords = useProblemWords();
  const [pending, startTransition] = useTransition();

  /** `show` draws the change at once, inside the transition, for `useOptimistic`. */
  function run(
    action: BrandActionInput,
    { onDone, show }: { onDone?: () => void; show?: () => void } = {},
  ) {
    // Some controls only look busy, and a double click on one would send it twice.
    if (pending) {
      return;
    }

    startTransition(async () => {
      show?.();
      const { data: answer, error } = await safeAsync(() => brandAction(action));
      unstable_rethrow(error);

      if (answer?.status === "done") {
        onDone?.();
      } else {
        showErrorToast(toWords(answer));
      }
    });
  }

  return { pending, run };
}
