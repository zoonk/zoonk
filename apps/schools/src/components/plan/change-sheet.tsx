"use client";

import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";

const MOST_WORDS = 500;

/** What should change, in the teacher's own words. A ready answer is one press. */
export function ChangeSheet({
  busy,
  onChange,
  onClose,
  tooLongFor,
}: {
  busy: boolean;
  onChange: (said: string) => void;
  onClose: () => void;
  /** The minutes there are, when the class was written for more. */
  tooLongFor: number | null;
}) {
  const t = useExtracted();
  const [words, setWords] = useState("");
  const label = t("What should change?");

  const ready = [
    ...(tooLongFor === null
      ? []
      : [t("I only have {minutes, number} minutes", { minutes: tooLongFor })]),
    t("Another activity"),
    t({ description: "[button] Asks for a class that needs no paper.", message: "No paper" }),
  ];

  return (
    <FormSheet
      action={t({ description: "Changes a class plan as asked.", message: "Change it" })}
      busy={busy}
      canSave={words.trim() !== ""}
      onClose={onClose}
      onSubmit={() => onChange(words.trim())}
      title={label}
    >
      <Textarea
        aria-label={label}
        maxLength={MOST_WORDS}
        onChange={(event) => setWords(event.target.value)}
        rows={3}
        value={words}
      />
      <div className="flex flex-wrap gap-2">
        {ready.map((said) => (
          <Button key={said} onClick={() => onChange(said)} type="button" variant="outline">
            {said}
          </Button>
        ))}
      </div>
    </FormSheet>
  );
}
