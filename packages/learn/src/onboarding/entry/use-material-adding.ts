"use client";

import { useEffect, useRef } from "react";
import { useSpendAllowance } from "../../_components/allowance-context";
import {
  type AttachBound,
  type AttachOutcome,
  type AttachedSource,
  type GoalAttachActions,
} from "../onboarding-actions";
import { type StartAttachment } from "./material-goal";
import { type AttachFailure, toHeldText, withoutItem } from "./material-items";

/** Pasted text takes none of the learner's uploads; a file or a link takes one. */
function takesUpload(item: StartAttachment): boolean {
  return item.kind !== "text";
}

/**
 * A refusal took none of the learner's uploads. A link is counted before it's read and a file when its
 * upload was signed, so any other failure stays counted, as the server counts it. A guest's file too
 * big to send was never signed.
 */
function isRefusal(outcome: AttachOutcome): boolean {
  if (outcome.status === "overBound") {
    return outcome.bound === "size";
  }

  return ["limitReached", "signInRequired", "slowDown"].includes(outcome.status);
}

/** A guest's material past their bounds stays, marked with what it's past, and is never sent. */
function markOverBound({
  bound,
  id,
  items,
}: {
  bound: AttachBound;
  id: string;
  items: StartAttachment[];
}): StartAttachment[] {
  return items.map((item) =>
    item.id === id
      ? { ...item, adding: false, held: false, overBound: bound, readStatus: "readable" }
      : item,
  );
}

/** An address read as a title: what a page with no title of its own is named by. */
function isAddress(title: string): boolean {
  return !/\s/u.test(title) && /^[\w-]+(?:\.[\w-]+)+(?:\/|$)/u.test(title);
}

/**
 * A file keeps the name the learner picked it by, and a link its site until its page gives a real
 * title, so a chip doesn't change as it lands.
 */
function getAddedTitle({ item, source }: { item: StartAttachment; source: AttachedSource }) {
  if (item.kind === "file" || item.kind === "image") {
    return item.title;
  }

  return item.kind === "link" && (!source.title || isAddress(source.title))
    ? item.title
    : source.title;
}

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
  // Taken out of the box, a chip's own id or the source it became, until that source lands again.
  const removed = useRef(new Set<string>());
  // The box as last drawn, so material added while a send waits goes with it too.
  const shown = useRef(items);
  const spend = useSpendAllowance();

  useEffect(() => {
    shown.current = items;
  });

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
      if (takesUpload(item) && isRefusal(outcome)) {
        spend("upload", -1);
      }

      if (outcome.status === "overBound") {
        setItems((current) => markOverBound({ bound: outcome.bound, id: item.id, items: current }));
        return null;
      }

      if (!removed.current.has(item.id)) {
        const page = item.kind === "link" && outcome.status === "unsupported";
        setFailure(page ? { status: "unreadableLink" } : outcome);
      }

      return null;
    }

    // Taken out while on its way: it neither lands nor replaces another chip of the same source.
    if (removed.current.has(item.id)) {
      return null;
    }

    removed.current.delete(outcome.source.id);
    const title = getAddedTitle({ item, source: outcome.source });

    const added = {
      ...outcome.source,
      kind: item.kind,
      preview: item.preview,
      text: item.text,
      title,
    };

    setItems((current) => replaceItem({ id: item.id, item: added, items: current }));

    // Held material was announced as it landed in the box.
    if (!item.held) {
      onAdded(outcome.source);
    }

    return added;
  };

  /** A file or a link that couldn't be added leaves the box; the line under it says why. */
  const start = ({ item, run }: { item: StartAttachment; run: () => Promise<AttachOutcome> }) => {
    // A file or a link takes one of the learner's uploads as it starts, so the count moves once.
    spend("upload");

    const added = settle({ item, run }).then((result) => {
      if (!result) {
        setItems((current) =>
          current.some((kept) => kept.id === item.id && kept.overBound)
            ? current
            : withoutItem({ id: item.id, items: current }),
        );
      }

      return result;
    });

    pending.current.set(item.id, added);
  };

  const registerHeld = (item: StartAttachment) => {
    if (takesUpload(item)) {
      spend("upload");
    }

    return settle({
      item,
      run: () =>
        item.url
          ? attach.link({ language, url: item.url })
          : attach.text({ language, text: item.text ?? "", title: item.title }),
    });
  };

  const ready = (item: StartAttachment): Promise<StartAttachment | null> => {
    if (item.adding) {
      return pending.current.get(item.id) ?? Promise.resolve(null);
    }

    return item.held ? registerHeld(item) : Promise.resolve(item);
  };

  /**
   * The material as sent: what's still on its way is waited for and held material is added now,
   * with `typed` words as text of their own where words are the material. Material added while it
   * waits is waited for too, and what the learner took out goes neither way. Null when any of the
   * rest couldn't be added, so nothing goes without it.
   */
  const prepare = async (typed?: string): Promise<StartAttachment[] | null> => {
    setFailure(null);
    const prepared = new Map<string, StartAttachment | null>();
    let waiting: readonly StartAttachment[] = items;

    while (waiting.length > 0) {
      const batch = waiting;
      // oxlint-disable-next-line no-await-in-loop -- Each round waits for what was added during the last.
      const added = await Promise.all(batch.map((item) => ready(item)));
      batch.forEach((item, index) => prepared.set(item.id, added[index] ?? null));
      waiting = shown.current.filter((item) => !prepared.has(item.id));
    }

    const kept = [...prepared]
      .filter(([id, item]) => !removed.current.has(id) && !removed.current.has(item?.id ?? ""))
      .map(([, item]) => item);

    const words = typed ? await ready(toHeldText(typed)) : undefined;
    const sent = [...kept, ...(words === undefined ? [] : [words])];

    if (!sent.every((item) => item !== null)) {
      return null;
    }

    return sent.filter(
      (item, index) => !item.overBound && sent.findIndex((other) => other.id === item.id) === index,
    );
  };

  const forget = (id: string) => {
    pending.current.delete(id);
    removed.current.add(id);
  };

  return { forget, prepare, start };
}
