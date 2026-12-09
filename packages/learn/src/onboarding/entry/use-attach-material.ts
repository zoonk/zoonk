"use client";

import { MAX_PASTED_TEXT_LENGTH } from "@zoonk/core/library/sources/source-limits";
import { useState } from "react";
import { type AttachedSource, type GoalAttachActions } from "../onboarding-actions";
import { type StartAttachment } from "./material-goal";
import {
  type AttachFailure,
  fileKind,
  localId,
  toHeldLink,
  toHeldText,
  withoutItem,
} from "./material-items";
import { toPastedMaterial } from "./pasted-material";
import { useMaterialAdding } from "./use-material-adding";

type Items = {
  items: readonly StartAttachment[];
  setItems: React.Dispatch<React.SetStateAction<StartAttachment[]>>;
};

/** What the uploads route reads. */
export const ACCEPTED_FILES =
  ".pdf,.docx,.pptx,.txt,.md,.jpg,.jpeg,.png,.webp,application/pdf,text/plain,text/markdown,image/jpeg,image/png,image/webp";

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
  linksCapped,
  maxSources,
  onAdded,
  setItems,
}: Items & {
  attach: GoalAttachActions;
  canAttach: boolean;
  language: string;
  /** No uploads left: a lone link stays in the words, where the limit already shows. */
  linksCapped: boolean;
  maxSources: number;
  onAdded: (source: AttachedSource) => void;
}) {
  const [failure, setFailure] = useState<AttachFailure | null>(null);
  const [asksAccount, setAsksAccount] = useState(false);
  const left = maxSources - items.length;
  const adding = useMaterialAdding({ attach, items, language, onAdded, setFailure, setItems });

  const hold = (item: StartAttachment) => {
    setFailure(null);
    setItems((current) => [...current, item]);
  };

  const addFiles = (files: readonly File[]) => {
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

  const addLink = (url: string) => {
    const held = toHeldLink(url);

    if (!canAttach) {
      setAsksAccount(true);
      hold(held);
      return;
    }

    const item: StartAttachment = { ...held, adding: true, held: false, readStatus: "reading" };
    hold(item);
    adding.start({ item, run: () => attach.link({ language, url }) });
  };

  const addText = (text: string) => {
    hold(toHeldText(text));

    if (!canAttach) {
      setAsksAccount(true);
    }
  };

  /** True when the paste became material, so the words keep nothing of it. */
  const paste = ({
    files,
    selectionLength,
    text,
    wordsLength,
  }: {
    files: readonly File[];
    selectionLength: number;
    text: string;
    wordsLength: number;
  }): boolean => {
    if (files.length > 0) {
      addFiles(files);
      return true;
    }

    const pasted = toPastedMaterial({ pasted: text, selectionLength, wordsLength });

    if (pasted.kind === "inline" || (pasted.kind === "link" && canAttach && linksCapped)) {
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

    if (pasted.kind === "link") {
      addLink(pasted.url);
    } else {
      addText(pasted.text);
    }

    return true;
  };

  const remove = (id: string) => {
    adding.forget(id);
    setFailure(null);
    setItems((current) => withoutItem({ id, items: current }));
  };

  const putBack = (id: string) => setItems((current) => current.filter((item) => item.id !== id));

  return {
    addFiles,
    askAccount: () => setAsksAccount(true),
    asksAccount: asksAccount || (!canAttach && items.length > 0),
    failure,
    left,
    paste,
    prepare: adding.prepare,
    putBack,
    remove,
  };
}
