"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { useSecondStep } from "../second-step/second-step-provider";

type Answer = { reason?: string; status: string };

/** Why a change was turned down, for the reasons someone can do something about. */
function useReasons(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    alreadyThere: t("They’re already there."),
    closedYear: t("That school year is closed."),
    otherWay: t("Open the other person’s page and join them from there."),
    practiceSpace: t("Only first names until your school is confirmed."),
    sameClass: t("They’re in that class already."),
    sameNumber: t("Someone here already has that number."),
    tooEarly: t("That’s before they joined this class."),
    tooLate: t("Someone has written about them in the new class, so it can’t be undone."),
    unreadable: t("We can’t read that phone or email."),
  };
}

/**
 * Runs one change, says why when it's turned down, and reads the page again when it isn't. Someone who
 * closes the question of whether it's them changed their mind, so nothing is said.
 */
export function usePersonChange() {
  const router = useRouter();
  const reasons = useReasons();
  const onFailed = useChangeSaveFailed();
  const withSecondStep = useSecondStep();
  const [isChanging, startTransition] = useTransition();

  function change<Result extends Answer>(
    run: () => Promise<Result>,
    onDone?: (result: Extract<Result, { status: "ready" }>) => void,
    /** Shows the change before it's saved, with an optimistic state that goes back by itself when it isn't. */
    showAtOnce?: () => void,
  ) {
    startTransition(async () => {
      showAtOnce?.();
      const { data } = await safeAsync(() => withSecondStep(run));
      const reason = data?.reason && reasons[data.reason];

      if (data?.status === "ready") {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The status just said so.
        onDone?.(data as Extract<Result, { status: "ready" }>);
        router.refresh();
      } else if (reason) {
        showErrorToast(reason);
      } else if (data?.status !== "secondStepNeeded") {
        onFailed();
      }
    });
  }

  return { change, isChanging };
}
