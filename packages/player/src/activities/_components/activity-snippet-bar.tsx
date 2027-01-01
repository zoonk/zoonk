"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useLayoutEffect, useRef } from "react";
import { type CodeSnippet, insertAtCursor } from "../_utils/insert-at-cursor";

export function useInsertSnippet({
  onChange,
  value,
}: {
  onChange: (value: string) => void;
  value: string;
}) {
  const fieldRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const cursorRef = useRef<number | null>(null);

  // React moves the caret when it writes the controlled value; restore it before the next input.
  useLayoutEffect(() => {
    const cursor = cursorRef.current;
    const field = fieldRef.current;

    if (cursor === null || !field) {
      return;
    }

    cursorRef.current = null;
    field.focus();
    field.setSelectionRange(cursor, cursor);
  });

  function insert(snippet: CodeSnippet) {
    const field = fieldRef.current;

    const selection = {
      end: field?.selectionEnd ?? value.length,
      start: field?.selectionStart ?? value.length,
    };

    const next = insertAtCursor({
      selectionEnd: selection.end,
      selectionStart: selection.start,
      snippet,
      value,
    });

    onChange(next.value);

    cursorRef.current = next.cursor;
  }

  return { fieldRef, insert };
}

/** Words and symbols that are hard to type on a phone, each one press away and all in sight. */
export function ActivitySnippetBar({
  isDone,
  label,
  onInsert,
  snippets,
}: {
  /** Nothing is left to type: they leave, and their room stays so nothing under them moves. */
  isDone: boolean;
  label: string;
  onInsert: (snippet: CodeSnippet) => void;
  snippets: readonly (CodeSnippet & { label: string; name: string })[];
}) {
  return (
    <div
      aria-label={label}
      className={cn("flex flex-wrap gap-2", isDone && "invisible")}
      data-slot="activity-snippet-bar"
      inert={isDone}
      role="group"
    >
      {snippets.map((snippet) => (
        <Button
          aria-label={
            snippet.name === snippet.label ? undefined : `${snippet.label}, ${snippet.name}`
          }
          className="font-code min-w-(--control-height) px-3 text-sm font-normal"
          key={snippet.label}
          onClick={() => onInsert(snippet)}
          onMouseDown={(event) => event.preventDefault()}
          size="lg"
          type="button"
          variant="outline"
        >
          {snippet.label}
        </Button>
      ))}
    </div>
  );
}
