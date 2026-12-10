"use client";

import { MAX_GOAL_SOURCES } from "@zoonk/core/goals/goal-input-limits";
import { safeAsync } from "@zoonk/utils/error";
import { startTransition, useState, useTransition } from "react";
import { useShownUploads } from "../onboarding/entry/attach-notices";
import { useGoalFieldAction } from "../onboarding/entry/goal-field";
import { type StartAttachment } from "../onboarding/entry/material-goal";
import { useAttachMaterial } from "../onboarding/entry/use-attach-material";
import { settleReads, useFollowReading } from "../onboarding/entry/use-follow-reading";
import { usePastedText } from "../onboarding/entry/use-pasted-text";
import { type AttachedSource, type GoalAttachActions } from "../onboarding/onboarding-actions";

export type ToolBoxState = ReturnType<typeof useToolBox>;

/** Material that goes when the box is sent: not a guest's refused whole, nor one gone since. */
function isSendable(item: StartAttachment): boolean {
  return !item.overBound && !item.missing;
}

/**
 * A free tool's box, the goal box's way: words, and the learner's own material picked, dropped or
 * pasted into it. A file is added as it's picked and read while they type; pasted text waits on
 * this device until the box is sent. Sending waits for every piece, then hands `onSend` the words
 * and the sources; when any piece can't be added, nothing is sent and its line says why. A guest's
 * file past their bounds stays as a chip that says so, and is never sent. `onFailed` shows the
 * tool's own line when sending broke on the way.
 */
export function useToolBox({
  attach,
  defaultValue,
  language,
  onFailed,
  onSend,
}: {
  attach: GoalAttachActions;
  defaultValue?: string;
  language: string;
  onFailed: () => void;
  onSend: (sent: { sourceIds: string[]; words: string }) => Promise<void>;
}) {
  const [attached, setAttached] = useState<StartAttachment[]>([]);
  const [added, setAdded] = useState<AttachedSource | null>(null);
  // The form resets to these as it sends, so words that don't go stay in the box.
  const [heldWords, setHeldWords] = useState<string | null>(null);
  const [hasWords, setHasWords] = useState(Boolean(defaultValue?.trim()));
  const [sending, startSending] = useTransition();
  const capped = Boolean(useShownUploads()?.limit);
  const hasMaterial = attached.some((item) => isSendable(item));

  useFollowReading({
    onSettled: (settled) => setAttached((current) => settleReads({ settled, sources: current })),
    read: attach.readStatus,
    sources: attached,
  });

  const material = useAttachMaterial({
    attach,
    canAttach: true,
    items: attached,
    language,
    linksCapped: capped,
    maxSources: MAX_GOAL_SOURCES,
    onAdded: setAdded,
    setItems: setAttached,
  });

  const send = (words: string) => {
    startTransition(() => setHeldWords(words));

    startSending(async () => {
      const ready = await material.prepare().catch(() => null);
      const sourceIds = ready?.filter((item) => isSendable(item)).map((item) => item.id);

      if (!sourceIds || (sourceIds.length === 0 && !words)) {
        return;
      }

      const { error } = await safeAsync(() => onSend({ sourceIds, words }));

      if (error) {
        onFailed();
      }
    });
  };

  const shownWords = heldWords ?? defaultValue;

  const goal = useGoalFieldAction({
    canSendEmpty: hasMaterial,
    defaultValue: shownWords,
    onSend: send,
  });

  const field = {
    ...goal,
    field: {
      ...goal.field,
      onInput: (event: React.InputEvent<HTMLTextAreaElement>) => {
        goal.field.onInput(event);
        setHasWords(Boolean(event.currentTarget.value.trim()));
      },
    },
  };

  const pasted = usePastedText({ attached, goal: field, material });

  return {
    added,
    attached,
    capped,
    /** What the box holds after a send that didn't leave the page. */
    defaultValue: shownWords,
    field,
    hasMaterial,
    hasWords,
    /** Sent ids the server can't read anymore stay as chips that say so, to remove and add again. */
    markMissing: (sourceIds: readonly string[]) =>
      setAttached((current) =>
        current.map((item) => (sourceIds.includes(item.id) ? { ...item, missing: true } : item)),
      ),
    material,
    pasted,
    sending,
  };
}
