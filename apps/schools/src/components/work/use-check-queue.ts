import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useReason } from "../reason/reason-provider";
import { type CheckItem, type Draft, getItemKey, saveChecked, startDraft } from "./checked";

/**
 * One at a time, all the answers to one question together. The next comes at once and each is saved behind it, so
 * reading thirty never waits. The last one can be taken back, and shows as they left it.
 */
export function useCheckQueue(items: ToCheck["items"]) {
  const t = useExtracted();
  // What there was to read when the page opened, whatever is saved since.
  const queue = useFirstValue(items);
  const [index, setIndex] = useState(0);
  const [drafts, setDrafts] = useState(new Map<string, Draft>());
  const withReason = useReason();
  const item = queue[index];
  const draft = (item && drafts.get(getItemKey(item))) ?? startDraft(item);

  const send = async (
    read: CheckItem,
    said: Parameters<typeof saveChecked>[1]["said"],
    at: number,
  ) => {
    const { data: isSaved, error } = await safeAsync(() => saveChecked(read, { said, withReason }));

    if (error || !isSaved) {
      showErrorToast(
        t({
          description: "A teacher's answer about a student's work didn't get through.",
          message: "{name} wasn’t saved. Check it again.",
          values: { name: read.name.short },
        }),
      );

      setIndex(at);
    }
  };

  return {
    change: (next: Partial<Draft>) =>
      item && setDrafts((now) => new Map(now).set(getItemKey(item), { ...draft, ...next })),
    draft,
    index,
    item,
    /** `points` when they aren't all to be sent as they are. */
    say: (again: boolean, points = draft.points) => {
      if (item) {
        void send(item, { again, points, words: draft.words.trim() }, index);
        setIndex(index + 1);
      }
    },
    total: queue.length,
    /** Null on the first one. */
    undo:
      index > 0
        ? () => {
            const before = queue[index - 1];

            if (before) {
              setIndex(index - 1);
              void send(before, null, index - 1);
            }
          }
        : null,
  };
}

export type { CheckItem } from "./checked";
export type CheckQueue = ReturnType<typeof useCheckQueue>;
