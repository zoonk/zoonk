"use client";

import { finishChangeAction, undoChangeAction } from "@/lib/dashboard/change-actions";
import { type PublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import { useChangeSaveErrorMessage } from "@zoonk/learn/_components/save-error";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";

const ASK_AGAIN_MS = 4000;
/** About three minutes: a new picture or recording is done well before. */
const MAX_ASKS = 45;

function wait() {
  return new Promise((resolve) => {
    setTimeout(resolve, ASK_AGAIN_MS);
  });
}

/** Asks until the edit is live, its new pictures and audio included. */
async function finish(answer: PublishAnswer, asksLeft = MAX_ASKS): Promise<PublishAnswer> {
  if ((answer.status !== "finishing" && answer.status !== "preparing") || asksLeft === 0) {
    return answer;
  }

  await wait();
  const { data } = await safeAsync(() => finishChangeAction(answer.batchId));
  return finish(data ?? answer, asksLeft - 1);
}

function useProblemWords() {
  const t = useExtracted();
  const failed = useChangeSaveErrorMessage();

  const words: Partial<Record<PublishAnswer["status"], string>> = {
    changed: t("Someone changed this since you opened it. Reload the page to see it."),
    forbidden: t("Only an owner or an admin can do this."),
    limitReached: t("Your monthly limit is full. This goes live once it’s raised."),
    preparing: t("This needs new pictures or audio. It goes live when they’re ready."),
    subscriptionNeeded: t("Subscribe to change your page and its courses."),
  };

  return (status?: PublishAnswer["status"]) => (status && words[status]) ?? failed;
}

/** Puts a person's own edit live at once, and offers the way back. */
export function usePublish() {
  const t = useExtracted();
  const toWords = useProblemWords();
  const [publishing, startTransition] = useTransition();
  const [preparing, setPreparing] = useState(false);

  function undo(target: Parameters<typeof undoChangeAction>[0]) {
    startTransition(async () => {
      const { data } = await safeAsync(() => undoChangeAction(target));
      const answer = data && (await finish(data));

      if (answer?.status !== "published") {
        showErrorToast(
          answer?.status === "changed"
            ? t("Someone changed it since, so it stays.")
            : toWords(answer?.status),
        );
      }
    });
  }

  function publish({
    message,
    onStart,
    onPublished,
    save,
  }: {
    /** What the person hears once it's live. */
    message: string;
    onPublished?: () => void;
    /** Shows the edit before the server answers. */
    onStart?: () => void;
    save: () => Promise<PublishAnswer>;
  }) {
    startTransition(async () => {
      onStart?.();
      const { data } = await safeAsync(save);
      setPreparing(data?.status === "preparing");
      const answer = data && (await finish(data));
      setPreparing(false);

      if (answer?.status !== "published") {
        showErrorToast(toWords(answer?.status));
        return;
      }

      startTransition(() => onPublished?.());

      showSuccessToast(message, {
        label: t("Undo"),
        onClick: () => undo({ batchId: answer.batchId }),
      });
    });
  }

  return { preparing, publish, publishing, undo };
}
