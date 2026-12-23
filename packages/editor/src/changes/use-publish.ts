"use client";

import { type PublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import { useChangeSaveErrorMessage } from "@zoonk/learn/_components/save-error";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { type ChangeActions, type UndoTarget } from "./change-actions";

const ASK_AGAIN_MS = 4000;
/** About three minutes: a new picture or recording is done well before. */
const MAX_ASKS = 45;

function wait() {
  return new Promise((resolve) => {
    setTimeout(resolve, ASK_AGAIN_MS);
  });
}

/** Asks until the edit is live, its new pictures and audio included. */
async function finish(
  actions: ChangeActions,
  answer: PublishAnswer,
  asksLeft = MAX_ASKS,
): Promise<PublishAnswer> {
  if ((answer.status !== "finishing" && answer.status !== "preparing") || asksLeft === 0) {
    return answer;
  }

  await wait();
  const { data } = await safeAsync(() => actions.finish(answer.batchId));
  return finish(actions, data ?? answer, asksLeft - 1);
}

function useProblemWords() {
  const t = useExtracted();
  const failed = useChangeSaveErrorMessage();

  const words: Partial<Record<PublishAnswer["status"], string>> = {
    changed: t("Someone else changed this first. Check it and try again."),
    forbidden: t("Only an owner or an admin can do this."),
    limitReached: t("Your monthly limit is full. This goes live once it’s raised."),
    preparing: t("This needs new pictures or audio. It goes live when they’re ready."),
    subscriptionNeeded: t("Subscribe to change your page and its courses."),
  };

  return (status?: PublishAnswer["status"]) => (status && words[status]) ?? failed;
}

/** Puts a person's own edit live at once, and offers the way back. */
export function usePublish(actions: ChangeActions) {
  const t = useExtracted();
  const toWords = useProblemWords();
  const [publishing, startTransition] = useTransition();
  const [preparing, setPreparing] = useState(false);

  function undo(target: UndoTarget) {
    startTransition(async () => {
      const { data } = await safeAsync(() => actions.undo(target));
      const answer = data && (await finish(actions, data));

      if (answer?.status !== "published") {
        showErrorToast(
          answer?.status === "changed"
            ? t("Someone changed it since, so it stays.")
            : toWords(answer?.status),
        );

        return;
      }

      showSuccessToast(t({ description: "A change someone took back later.", message: "Undone" }));
    });
  }

  function publish({
    isForGood = false,
    message,
    onStart,
    onPublished,
    onRefused,
    save,
  }: {
    /** Nothing brings it back, so no Undo is offered. */
    isForGood?: boolean;
    /** What the person hears once it's live. */
    message: string;
    /** `kept` names the fields someone else changed first, which didn't go live. */
    onPublished?: (kept: readonly string[]) => void;
    /** None of it is live, nor will be. Not called while that's unknown, such as with no answer. */
    onRefused?: () => void;
    /** Shows the edit before the server answers. */
    onStart?: () => void;
    save: () => Promise<PublishAnswer>;
  }) {
    startTransition(async () => {
      onStart?.();
      const { data } = await safeAsync(save);
      setPreparing(data?.status === "preparing");
      const answer = data && (await finish(actions, data));
      setPreparing(false);

      if (answer?.status !== "published") {
        if (answer && !("batchId" in answer)) {
          startTransition(() => onRefused?.());
        }

        showErrorToast(toWords(answer?.status));
        return;
      }

      startTransition(() => onPublished?.((data && "kept" in data && data.kept) || []));

      showSuccessToast(
        message,
        isForGood
          ? undefined
          : { label: t("Undo"), onClick: () => undo({ batchId: answer.batchId }) },
      );
    });
  }

  return { preparing, publish, publishing, undo };
}
