"use client";

import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";

const MOST_WORDS = 1000;

/** What one of the two people of a plan writes to the other: a change to make, or an answer. */
export function WordsSheet({
  busy,
  onClose,
  onSend,
  title,
}: {
  busy: boolean;
  onClose: () => void;
  onSend: (words: string) => void;
  title: string;
}) {
  const t = useExtracted();
  const [words, setWords] = useState("");

  return (
    <FormSheet
      action={t("Send")}
      busy={busy}
      canSave={words.trim() !== ""}
      onClose={onClose}
      onSubmit={() => onSend(words.trim())}
      title={title}
    >
      <Textarea
        aria-label={title}
        maxLength={MOST_WORDS}
        onChange={(event) => setWords(event.target.value)}
        rows={4}
        value={words}
      />
    </FormSheet>
  );
}
