"use client";

import { isWhyNeeded, useReason } from "@/components/reason/reason-provider";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { useTransition } from "react";

type Answer<Data> = { status: string } & { data?: Data; reason?: string };

/** What each reason to refuse reads as. Null where the page, read again, shows what changed by itself. */
type Why = Partial<Record<string, string | null>>;

/**
 * Sends one change at a time, and asks for the second step or the reason when it's needed. A refusal says why in the
 * screen's own words, and anything else that went wrong is the app's one "didn't save". Someone who closes
 * either question changed their mind, so nothing is said.
 */
export function useChange(
  whyByDefault: Why = {},
  /** What else to do for a reason, such as reading again what somebody else changed. */
  { onRefused = {} }: { onRefused?: Partial<Record<string, () => void>> } = {},
) {
  const router = useRouter();
  const onFailed = useChangeSaveFailed();
  const t = useExtracted();
  const withReason = useReason();
  const [pending, startTransition] = useTransition();

  const everywhere: Why = {
    held: t({
      description:
        "To a teacher (an adult) who tried to delete a photo while a court asked for the records.",
      message: "Your school has to keep this for now.",
    }),
    someoneAbove: t("Only whoever leads the school can change this now."),
    studentEmail: t("That’s the student’s own email. Write their family’s."),
    tooManyEmails: t(
      "You can email 200 people until we’ve checked who runs your school. Print the codes for the rest.",
    ),
  };

  function change<Data>(
    send: (why?: string) => Promise<Answer<Data>>,
    {
      onDone,
      show,
      why = whyByDefault,
    }: {
      onDone?: (data: Data) => void;
      /** Shows it as done on the way, with a `useOptimistic` setter: what isn't saved goes back by itself. */
      show?: () => void;
      why?: Why;
    } = {},
  ) {
    startTransition(async () => {
      show?.();
      const { data: answer, error } = await safeAsync(() => withReason(send));
      // One that leaves for another site stays busy until that page answers.
      unstable_rethrow(error);

      if (answer?.status === "ready" && answer.data !== undefined) {
        onDone?.(answer.data);
        router.refresh();
        return;
      }

      const reason = answer?.reason ? { ...everywhere, ...why }[answer.reason] : undefined;

      const changedTheirMind =
        answer && (answer.status === "secondStepNeeded" || isWhyNeeded(answer));

      onRefused[answer?.reason ?? ""]?.();

      if (reason) {
        showErrorToast(reason);
      } else if (reason === null) {
        router.refresh();
      } else if (!changedTheirMind) {
        onFailed();
      }

      // It isn't theirs anymore, such as after their role ended: the page, read again, says so.
      if (answer?.status === "notFound") {
        router.refresh();
      }
    });
  }

  return { change, pending };
}
