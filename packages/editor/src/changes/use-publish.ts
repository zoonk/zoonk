"use client";

import { type PublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import { useChangeSaveErrorMessage } from "@zoonk/learn/_components/save-error";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRef, useState, useTransition } from "react";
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
    subscriptionNeeded: t("This change takes a subscription."),
  };

  return (status?: PublishAnswer["status"]) => (status && words[status]) ?? failed;
}

/**
 * One key for what a press sends until its answer comes, so a press nobody heard back from, sent
 * again, is the same one and adds nothing twice.
 */
function useRequestKey() {
  const request = useRef<{ key: string; sent: string } | null>(null);

  return {
    forget: () => {
      request.current = null;
    },
    keyOf: (sends: object): string => {
      const sent = JSON.stringify(sends);
      const key = request.current?.sent === sent ? request.current.key : crypto.randomUUID();
      request.current = { key, sent };
      return key;
    },
  };
}

/** Puts a person's own edit live at once, and offers the way back. */
export function usePublish(actions: ChangeActions) {
  const t = useExtracted();
  const toWords = useProblemWords();
  const [publishing, startTransition] = useTransition();
  const [preparing, setPreparing] = useState(false);
  const { forget, keyOf } = useRequestKey();

  function undo(target: UndoTarget, onUndone?: () => void) {
    startTransition(async () => {
      const { data } = await safeAsync(() =>
        actions.undo({ ...target, requestKey: keyOf(target) }),
      );

      const answer = data && (await finish(actions, data));

      if (answer) {
        forget();
      }

      if (answer?.status !== "published") {
        showErrorToast(
          answer?.status === "changed"
            ? t("Someone changed it since, so it stays.")
            : toWords(answer?.status),
        );

        return;
      }

      startTransition(() => onUndone?.());
      showSuccessToast(t({ description: "A change someone took back later.", message: "Undone" }));
    });
  }

  function publish({
    isForGood = false,
    message,
    onStart,
    onPublished,
    onRefused,
    onUndone,
    save,
  }: {
    /** Nothing brings it back, so no Undo is offered. */
    isForGood?: boolean;
    /** What the person hears once it's live. Left out when the page itself says it. */
    message?: string;
    /** `kept` names the fields someone else changed first, which didn't go live. */
    onPublished?: (kept: readonly string[]) => void;
    /** None of it is live, nor will be. Not called while that's unknown, such as with no answer. */
    onRefused?: () => void;
    /** Its Undo went through, such as to leave the page of what it added. */
    onUndone?: () => void;
    /** Shows the edit before the server answers. */
    onStart?: () => void;
    /** `told`: what stopped it is said where it is, so nothing else is. `keyOf` names what it adds, for the server to add it once however often it's sent. */
    save: (keyOf: (sends: object) => string) => Promise<PublishAnswer | { status: "told" }>;
  }) {
    startTransition(async () => {
      onStart?.();
      const { data } = await safeAsync(() => save(keyOf));

      if (data?.status === "told") {
        forget();
        return;
      }

      setPreparing(data?.status === "preparing");
      const answer = data && (await finish(actions, data));
      setPreparing(false);

      if (answer?.status === "published" || (answer && !("batchId" in answer))) {
        forget();
      }

      if (answer?.status !== "published") {
        if (answer && !("batchId" in answer)) {
          startTransition(() => onRefused?.());
        }

        showErrorToast(toWords(answer?.status));
        return;
      }

      startTransition(() => onPublished?.((data && "kept" in data && data.kept) || []));

      if (message) {
        showSuccessToast(
          message,
          isForGood || !("batchId" in answer)
            ? undefined
            : { label: t("Undo"), onClick: () => undo({ batchId: answer.batchId }, onUndone) },
        );
      }
    });
  }

  return { preparing, publish, publishing, undo };
}
