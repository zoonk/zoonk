"use client";

import { MAX_GOAL_PROMPT_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { useRef, useState } from "react";
import { type GoalPaste } from "./goal-box";
import { type useGoalFieldAction } from "./goal-field";
import { type StartAttachment } from "./material-goal";
import { type useAttachMaterial } from "./use-attach-material";

function fitsInWords({ item, words }: { item: StartAttachment | null; words: string }): boolean {
  const text = item?.text ?? "";
  const joined = words.trim() ? `${words.trimEnd()}\n${text}` : text;
  return Boolean(text) && joined.length <= MAX_GOAL_PROMPT_LENGTH;
}

/** A pasted text read whole in its sheet, put back in the words, or taken back with undo. */
export function usePastedText({
  attached,
  goal,
  material,
}: {
  attached: readonly StartAttachment[];
  goal: Pick<ReturnType<typeof useGoalFieldAction>, "field" | "fill" | "replace">;
  material: Pick<
    ReturnType<typeof useAttachMaterial>,
    "paste" | "putBack" | "remove" | "undoPaste"
  >;
}) {
  const [open, setOpen] = useState<{ fits: boolean; id: string } | null>(null);
  // The words as a paste became a chip, so undo knows nothing was typed since.
  const pastedOver = useRef<string | null>(null);
  const opened = attached.find((item) => item.id === open?.id) ?? null;
  const readWords = () => goal.field.ref.current?.value ?? "";

  const openText = (id: string) => {
    const item = attached.find((current) => current.id === id) ?? null;
    setOpen({ fits: fitsInWords({ item, words: readWords() }), id });
  };

  /**
   * Undo right after a paste became a chip takes the paste back: into the words where it was pasted
   * when they can hold it, otherwise out of the box altogether.
   */
  const undoPaste = (): boolean => {
    const words = pastedOver.current;
    pastedOver.current = null;
    const field = goal.field.ref.current;

    if (words === null || !field || field.value !== words) {
      return false;
    }

    const text = material.undoPaste();

    if (text !== null && words.length + text.length <= MAX_GOAL_PROMPT_LENGTH) {
      goal.replace(
        `${words.slice(0, field.selectionStart)}${text}${words.slice(field.selectionEnd)}`,
      );
    }

    return text !== null;
  };

  const putBack = (item: StartAttachment) => {
    const words = readWords();
    setOpen(null);
    material.putBack(item.id);
    goal.fill(words.trim() ? `${words.trimEnd()}\n${item.text}` : (item.text ?? ""));
  };

  return {
    close: () => setOpen(null),
    fits: open?.fits ?? false,
    open: openText,
    opened,
    paste: (paste: GoalPaste) => {
      const taken = material.paste(paste);
      pastedOver.current = taken ? readWords() : null;
      return taken;
    },
    putBack,
    readWords,
    remove: (id: string) => {
      setOpen(null);
      material.remove(id);
    },
    undo: undoPaste,
  };
}
