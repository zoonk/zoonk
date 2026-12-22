"use client";

import { MAX_LINE_TEXT } from "@zoonk/core/brands/courses/line-limits";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { AskForChange, type LinePlace } from "./ask-for-change";
import { RichLine } from "./rich-line";

const FIELD_CLASS =
  "min-h-control -mx-2 -my-2 block w-[calc(100%+1rem)] resize-none rounded-lg px-2 py-2 field-sizing-content";

/**
 * A line reads as it does in the lesson until someone picks it. Then it's typed over in place, or
 * they say what to change and get it back rewritten, to read and type over like their own.
 */
export function EditableLine({
  draft,
  onChange,
  place,
  text,
}: {
  draft: string | undefined;
  onChange: (text: string) => void;
  place: LinePlace;
  text: string;
}) {
  const t = useExtracted();
  const field = useRef<HTMLTextAreaElement>(null);
  const [open, setOpen] = useState(false);
  const shown = draft ?? text;
  const isChanged = draft !== undefined && draft !== text;

  if (!open) {
    return (
      <button
        className={cn(
          FIELD_CLASS,
          "hover:bg-muted focus-visible:ring-ring/50 cursor-text text-start font-[inherit] whitespace-pre-line outline-none focus-visible:ring-[3px]",
          isChanged && "bg-selected-tint hover:bg-selected-tint",
        )}
        onClick={() => setOpen(true)}
        type="button"
      >
        <RichLine text={shown.trim() || text} />
      </button>
    );
  }

  return (
    <div
      className="flex flex-col gap-5"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <textarea
        aria-label={t("New text")}
        autoFocus
        className={cn(FIELD_CLASS, "ring-ring bg-background ring-2 outline-none")}
        maxLength={MAX_LINE_TEXT}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            onChange(text);
            setOpen(false);
          }
        }}
        ref={field}
        rows={1}
        value={shown}
      />
      <AskForChange
        line={shown}
        onRewritten={(rewritten) => {
          onChange(rewritten);
          field.current?.focus();
        }}
        place={place}
      />
    </div>
  );
}
