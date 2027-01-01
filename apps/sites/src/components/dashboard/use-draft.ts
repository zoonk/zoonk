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
  const [typed, setTyped] = useState<{ draft: Fields; started: Fields }>({
    draft: {},
    started: {},
  });

  const { draft, started } = typed;
  const words: Saved = { ...saved, ...draft };
  const ready: Fields = clean ? clean(words) : words;

  const changed = Object.keys(draft).filter(
    (field) => !isSame(ready[field] ?? null, saved[field] ?? null),
  );

  const pick = (values: Fields): Fields =>
    Object.fromEntries(changed.map((field) => [field, values[field] ?? null]));

  function edit(change: Partial<Saved> & Fields) {
    const before = Object.keys(change).map((field) => [field, saved[field] ?? null] as const);

    setTyped((current) => ({
      draft: { ...current.draft, ...change },
      started: { ...Object.fromEntries(before), ...current.started },
    }));
  }

  /**
   * Lets go of every field but these, which someone else changed and this person still wants, and
   * the ones typed in while the rest was saved.
   */
  function keep(fields: readonly string[]) {
    setTyped((current) => {
      const since = Object.keys(current.draft).filter(
        (field) => !isSame(current.draft[field], draft[field]),
      );

      const only = (values: Fields): Fields =>
        Object.fromEntries(
          Object.entries(values).filter(([field]) => [...fields, ...since].includes(field)),
        );

      return {
        draft: only(current.draft),
        started: {
          ...only(current.started),
          ...Object.fromEntries(since.map((field) => [field, ready[field] ?? null])),
        },
      };
    });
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
