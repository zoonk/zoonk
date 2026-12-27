"use client";

import { MAX_PASTED_TEXT_LENGTH } from "@zoonk/core/library/sources/source-limits";
import { useReducer, useRef, useState } from "react";
import { useLiveLimit } from "../../_components/help-limit-notice";
import { type AttachedSource, type GoalAttachActions } from "../onboarding-actions";
import { useShownUploads } from "./attach-notices";
import { type StartAttachment } from "./material-goal";
import {
  type AttachFailure,
  fileKind,
  localId,
  toHeldLink,
  toHeldText,
  withoutItem,
} from "./material-items";
import { toPastedMaterial, withLinksCapped } from "./pasted-material";
import { useMaterialAdding } from "./use-material-adding";

type Items = {
  items: readonly StartAttachment[];
  setItems: React.Dispatch<React.SetStateAction<StartAttachment[]>>;
};

// A signed-in learner can still paste text. Doing so doesn't reopen file uploads.
function attachmentFailure(current: AttachFailure | null, next: AttachFailure | null) {
  return !next && current?.status === "limitReached" ? current : next;
}

/** What the uploads route reads. */
export const ACCEPTED_FILES =
  ".pdf,.docx,.pptx,.txt,.md,.csv,.jpg,.jpeg,.png,.webp,application/pdf,text/plain,text/markdown,text/csv,image/jpeg,image/png,image/webp";

/**
 * The box's material: a file picked, dropped or pasted, a lone link, or a paste too long for the
 * words. Files and links are added as they come; pasted text stays on this device until the goal is
 * sent, so a paste costs nothing to take back. A guest's material is held the same way, and asks for
 * an account instead of being added.
 */
export function useAttachMaterial({
  attach,
  canAttach,
  items,
  language,
  maxSources,
  onAdded,
  setItems,
}: Items & {
  attach: GoalAttachActions;
  canAttach: boolean;
  language: string;
  maxSources: number;
  onAdded: (source: AttachedSource) => void;
}) {
  const [refusal, setFailure] = useReducer(attachmentFailure, null);
  const failure = useLiveLimit(refusal);
  const uploads = useShownUploads();
  const capped = canAttach && (Boolean(uploads?.limit) || failure?.status === "limitReached");
  const [asksAccount, setAsksAccount] = useState(false);
  const left = maxSources - items.length;
  const lastPasted = useRef<StartAttachment | null>(null);

  const adding = useMaterialAdding({ attach, items, language, onAdded, setFailure, setItems });

  /** Held material is in the box as it lands, so it's announced then. */
  const hold = (item: StartAttachment) => {
    setFailure(null);
    setItems((current) => [...current, item]);

    if (item.held) {
      onAdded(item);
    }
  };

  const addFiles = (files: readonly File[]) => {
    if (capped) {
      return;
    }

    if (!canAttach) {
      setAsksAccount(true);
      return;
    }

    if (files.length > left) {
      setFailure({ status: "full" });
    }

    const taken = files.slice(0, Math.max(left, 0));

    if (taken.length === 0) {
      return;
    }

    if (files.length <= left) {
      setFailure(null);
    }

    const added = taken.map((file) => ({
      file,
      item: {
        adding: true,
        id: localId(),
        kind: fileKind(file),
        preview: fileKind(file) === "image" ? URL.createObjectURL(file) : undefined,
        readStatus: "reading" as const,
        title: file.name,
      },
    }));

    setItems((current) => [...current, ...added.map(({ item }) => item)]);

    for (const { file, item } of added) {
      adding.start({ item, run: () => attach.file({ file, language }) });
    }
  };

  const addLink = (url: string): StartAttachment => {
    const held = toHeldLink(url);

    if (!canAttach) {
      setAsksAccount(true);
      hold(held);
      return held;
    }

    const item: StartAttachment = { ...held, adding: true, held: false, readStatus: "reading" };
    hold(item);
    adding.start({ item, run: () => attach.link({ language, url }) });
    return item;
  };

  const addText = (text: string): StartAttachment => {
    const item = toHeldText(text);
    hold(item);

    if (!canAttach) {
      setAsksAccount(true);
    }

    return item;
  };

  /**
   * True when the paste became material, so the words keep nothing of it. `onTaken` runs only when
   * it became a chip, not when it was refused.
   */
  const paste = ({
    files,
    onTaken,
    selectionLength,
    text,
    words,
  }: {
    files: readonly File[];
    onTaken?: () => void;
    selectionLength: number;
    text: string;
    words: string;
  }): boolean => {
    const wordsLength = words.length;
    lastPasted.current = null;

    if (files.length > 0) {
      addFiles(files);
      return true;
    }

    const found = toPastedMaterial({ pasted: text, selectionLength, wordsLength });

    const pasted = capped
      ? withLinksCapped({ pasted: found, selectionLength, wordsLength })
      : found;

    if (pasted.kind === "inline") {
      return false;
    }

    if (left <= 0) {
      setFailure({ status: "full" });
      return true;
    }

    if (pasted.kind === "text" && pasted.text.length > MAX_PASTED_TEXT_LENGTH) {
      setFailure({ status: "tooLong" });
      return true;
    }

    lastPasted.current = pasted.kind === "link" ? addLink(pasted.url) : addText(pasted.text);
    onTaken?.();
    return true;
  };

  const remove = (id: string) => {
    adding.forget(id);
    setFailure(null);
    setItems((current) => withoutItem({ id, items: current }));
  };

  /** The words a paste that just became a chip would have been, taking the chip away; else null. */
  const undoPaste = (): string | null => {
    const item = lastPasted.current;
    lastPasted.current = null;

    if (!item || !items.some((current) => current.id === item.id)) {
      return null;
    }

    remove(item.id);
    return item.text ?? item.url ?? null;
  };

  return {
    addFiles,
    askAccount: () => setAsksAccount(true),
    asksAccount: asksAccount || (!canAttach && items.length > 0),
    capped,
    failure,
    left,
    paste,
    prepare: adding.prepare,
    remove,
    undoPaste,
  };
}
