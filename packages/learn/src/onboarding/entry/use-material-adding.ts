"use client";

import { useEffect, useRef } from "react";
import { useSpendAllowance } from "../../_components/allowance-context";
import {
  type AttachOutcome,
  type AttachedSource,
  type GoalAttachActions,
} from "../onboarding-actions";
import { type StartAttachment } from "./material-goal";
import { type AttachFailure, toHeldText, withoutItem } from "./material-items";

function replaceItem({
  id,
  item,
  items,
}: {
  id: string;
  item: StartAttachment;
  items: StartAttachment[];
}): StartAttachment[] {
  // The same file sent again answers with the source it already became: one chip for it.
  const others = items.filter((current) => current.id !== item.id || current.id === id);
  return others.map((current) => (current.id === id ? item : current));
}

/**
 * Material on its way to becoming a source: each chip under this device's id until the source it
 * became replaces it, keeping what this device knows of it (its kind, its picture, a paste's words).
 */
export function useMaterialAdding({
  attach,
  items,
  language,
  onAdded,
  setFailure,
  setItems,
}: {
  attach: GoalAttachActions;
  items: readonly StartAttachment[];
  language: string;
  onAdded: (source: AttachedSource) => void;
  setFailure: (failure: AttachFailure | null) => void;
  setItems: React.Dispatch<React.SetStateAction<StartAttachment[]>>;
}) {
  const pending = useRef(new Map<string, Promise<StartAttachment | null>>());
  const gone = useRef(false);
  const spend = useSpendAllowance();

  useEffect(
    () => () => {
      gone.current = true;
    },
    [],
  );

  const settle = async ({
    item,
    run,
  }: {
    item: StartAttachment;
    run: () => Promise<AttachOutcome>;
  }): Promise<StartAttachment | null> => {
    const outcome = await run().catch((): AttachOutcome => ({ status: "failed" }));
    pending.current.delete(item.id);

    if (outcome.status !== "attached") {
      const page = item.kind === "link" && outcome.status === "unsupported";
      setFailure(page ? { status: "unreadableLink" } : outcome);
      return null;
    }

    // A file keeps the name the learner picked it by, so its chip doesn't change as it lands.
    const title = item.kind === "file" || item.kind === "image" ? item.title : outcome.source.title;

    const added = {
      ...outcome.source,
      kind: item.kind,
      preview: item.preview,
      text: item.text,
      title,
    };

    // A file or a link takes one of the learner's uploads; pasted text takes none.
    if (item.kind !== "text") {
      spend("upload");
    }

    setItems((current) => replaceItem({ id: item.id, item: added, items: current }));

    // Held material was announced as it landed in the box.
    if (!item.held) {
      onAdded(outcome.source);
    }

    return added;
  };

  /** A file or a link that couldn't be added leaves the box; the line under it says why. */
  const start = ({ item, run }: { item: StartAttachment; run: () => Promise<AttachOutcome> }) => {
    const added = settle({ item, run }).then((result) => {
      if (!result && !gone.current) {
        setItems((current) => withoutItem({ id: item.id, items: current }));
      }

      return result;
    });

    pending.current.set(item.id, added);
  };

  const registerHeld = (item: StartAttachment) =>
    settle({
      item,
      run: () =>
        item.url
          ? attach.link({ language, url: item.url })
          : attach.text({ language, text: item.text ?? "", title: item.title }),
    });

  const ready = (item: StartAttachment): Promise<StartAttachment | null> => {
    if (item.adding) {
      return pending.current.get(item.id) ?? Promise.resolve(null);
    }

    return item.held ? registerHeld(item) : Promise.resolve(item);
  };

  /**
   * The material as sent: what's still on its way is waited for and held material is added now,
   * with `typed` words as text of their own where words are the material. Null when any of it
   * couldn't be added, so nothing goes without it.
   */
  const prepare = async (typed?: string): Promise<StartAttachment[] | null> => {
    setFailure(null);
    const words = typed ? [toHeldText(typed)] : [];
    const added = await Promise.all([...items, ...words].map((item) => ready(item)));
    return added.every((item) => item !== null) ? added : null;
  };

  return { forget: (id: string) => pending.current.delete(id), prepare, start };
}
