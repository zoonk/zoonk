"use client";

import { fillField } from "@zoonk/ui/lib/fill-field";

export function BoxExample({
  fieldId,
  href,
  words,
}: {
  fieldId: string;
  href: string;
  words: string;
}) {
  return (
    <a
      className="st-choice"
      href={href}
      // oxlint-disable-next-line zoonk/held-press-control -- Before the page hydrates the link itself opens what the box would.
      onClick={(event) => {
        const field = document.querySelector<HTMLInputElement>(`#${fieldId}`);

        if (field && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
          event.preventDefault();
          fillField(field, words);
          field.focus();
          field.setSelectionRange(words.length, words.length);
        }
      }}
      rel="nofollow"
    >
      {words}
    </a>
  );
}
