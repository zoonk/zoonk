"use client";

import { type EditableText } from "@zoonk/core/brands/courses/get-brand-lesson";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { BoldIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { TheirChange } from "../their-change";
import { AskForChange, type LinePlace } from "./ask-for-change";
import { LessonWords } from "./lesson-words";
import { useBoldField } from "./use-bold-field";
import { type LineDraft } from "./use-line-drafts";

type LineProps = {
  line: EditableText;
  onAsk: React.ComponentProps<typeof AskForChange>["onAsk"];
  onChange: (text: string) => void;
  place: LinePlace;
  /** The line as it stands, this person's own changes included. */
  shown: string;
};

function OpenLine({
  line,
  onAsk,
  onChange,
  onClose,
  place,
  shown,
}: LineProps & { onClose: () => void }) {
  const t = useExtracted();
  const { isBold, ref, save, toggle } = useBoldField({ onChange, value: shown });
  // A title is drawn heavy already, so bold inside it wouldn't show.
  const canBold = line.role !== "title";

  return (
    <div
      className="flex flex-col gap-5"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          onClose();
        }
      }}
    >
      <div
        aria-label={t("New text")}
        aria-multiline="true"
        className="min-h-control ring-ring bg-background -mx-2 -my-2 rounded-lg px-2 py-2 text-pretty whitespace-pre-wrap ring-2 outline-none"
        contentEditable="plaintext-only"
        onInput={(event) => save(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            onChange(line.text);
            onClose();
          } else if (canBold && (event.metaKey || event.ctrlKey) && event.key === "b") {
            event.preventDefault();
            toggle();
          }
        }}
        ref={ref}
        role="textbox"
        tabIndex={0}
      />
      <div className="flex items-start gap-2">
        {canBold && (
          <Button
            aria-label={t({ description: "Makes the selected words bold.", message: "Bold" })}
            aria-pressed={isBold}
            className="size-control aria-pressed:bg-muted shrink-0"
            onClick={toggle}
            // Keeps what's selected in the line.
            onMouseDown={(event) => event.preventDefault()}
            size="icon"
            variant="outline"
          >
            <BoldIcon aria-hidden="true" />
          </Button>
        )}
        <AskForChange line={shown} onAsk={onAsk} place={place} />
      </div>
    </div>
  );
}

/**
 * A line reads as it does in the lesson until someone picks it. Then it's typed over in place, or
 * they say what to change and get it back rewritten, to read and type over like their own.
 */
export function EditableLine({
  draft,
  language,
  line,
  ...edit
}: Omit<LineProps, "shown"> & { draft: LineDraft | undefined; language: string }) {
  const t = useExtracted();
  const id = useId();
  const [open, setOpen] = useState(false);
  const shown = draft?.text ?? line.text;
  const isTheirs = draft && draft.started !== line.text && shown.trim() !== line.text;

  const theirs = isTheirs && (
    <div className="mt-4">
      <TheirChange onTake={() => edit.onChange(line.text)} words={withoutBold(line.text)} />
    </div>
  );

  if (open) {
    return (
      <>
        <OpenLine {...edit} line={line} onClose={() => setOpen(false)} shown={shown} />
        {theirs}
      </>
    );
  }

  return (
    <>
      <div className="relative">
        <button
          aria-describedby={id}
          aria-label={t("Change this line")}
          className={cn(
            "min-h-control hover:bg-muted focus-visible:ring-ring/50 absolute -inset-2 cursor-text rounded-lg outline-none focus-visible:ring-[3px]",
            shown !== line.text && "bg-selected-tint hover:bg-selected-tint",
          )}
          onClick={() => setOpen(true)}
          type="button"
        />
        <div className="pointer-events-none relative" id={id}>
          <LessonWords language={language} role={line.role} text={shown.trim() || line.text} />
        </div>
      </div>
      {theirs}
    </>
  );
}
