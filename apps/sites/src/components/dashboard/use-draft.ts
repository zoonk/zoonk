"use client";

import { type SeenEdit } from "@zoonk/core/brands/changes/publish-edits";
import { useState } from "react";

type Fields = SeenEdit["was"];

function isSame(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * What someone typed over a form's saved values, field by field, with what each one said when they
 * started. `clean` turns what they typed into what would be saved.
 */
export function useDraft<Saved extends Fields>({
  clean,
  saved,
}: {
  clean?: (words: Saved) => Fields;
  saved: Saved;
}) {
  const [draft, setDraft] = useState<Fields>({});
  const [started, setStarted] = useState<Fields>({});
  const words: Saved = { ...saved, ...draft };
  const ready: Fields = clean ? clean(words) : words;

  const changed = Object.keys(draft).filter(
    (field) => !isSame(ready[field] ?? null, saved[field] ?? null),
  );

  const pick = (values: Fields): Fields =>
    Object.fromEntries(changed.map((field) => [field, values[field] ?? null]));

  function edit(change: Partial<Saved> & Fields) {
    const before = Object.keys(change).map((field) => [field, saved[field] ?? null] as const);
    setDraft((current) => ({ ...current, ...change }));
    setStarted((current) => ({ ...Object.fromEntries(before), ...current }));
  }

  /** Lets go of every field but these, which someone else changed and this person still wants. */
  function keep(fields: readonly string[]) {
    const only = (current: Fields): Fields =>
      Object.fromEntries(Object.entries(current).filter(([field]) => fields.includes(field)));

    setDraft(only);
    setStarted(only);
  }

  return {
    edit,
    /** Someone else changed it since this person started on it. */
    isTheirs: (field: keyof Saved & string) =>
      changed.includes(field) && !isSame(started[field] ?? null, saved[field] ?? null),
    keep,
    ready,
    set: pick(ready),
    takeTheirs: (field: keyof Saved & string) =>
      keep(Object.keys(draft).filter((other) => other !== field)),
    /** What the form shows as saved now, so publishing replaces only what this person has seen. */
    was: pick(saved),
    words,
  };
}
