"use client";

import { type EditableText, type LessonScreen } from "@zoonk/core/brands/courses/get-brand-lesson";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

const MAX_TEXT = 5000;

const FIELD_CLASS =
  "-mx-2 -my-1 block w-[calc(100%+1rem)] resize-none rounded-lg px-2 py-1 field-sizing-content";

const ROLE_CLASS: Record<EditableText["role"], string> = {
  answer: "",
  text: "whitespace-pre-line",
  title: "text-section",
};

/** What a person wrote over a screen's lines, by the line's place. */
export type ScreenDraft = Readonly<Record<string, string>>;

export function toLineKey({ path }: Pick<EditableText, "path">): string {
  return path.join("\n");
}

/** Bold shows as bold; its marks come back only while the line is being edited. */
function RichLine({ text }: { text: string }) {
  // The group keeps what each pair of marks holds, so every other part is a bold one.
  return text.split(/\*\*(?<bold>\S(?:.*?\S)?)\*\*/u).map((part, index) =>
    index % 2 === 1 ? (
      // oxlint-disable-next-line react/no-array-index-key -- a line's parts never reorder
      <strong key={index}>{part}</strong>
    ) : (
      part
    ),
  );
}

function AnswerMark({ correct }: { correct: boolean | null }) {
  const t = useExtracted();

  return (
    <span
      aria-label={correct ? t("Right answer") : undefined}
      className={cn(
        "mt-1 grid size-4 shrink-0 place-items-center rounded-full border",
        correct && "border-success bg-success text-background",
      )}
      role={correct ? "img" : undefined}
    >
      {correct && <CheckIcon aria-hidden="true" className="size-3" strokeWidth={3} />}
    </span>
  );
}

/** A line reads as it does in the lesson until someone picks it, then it's typed over in place. */
function EditableLine({
  draft,
  onChange,
  text,
}: {
  draft: string | undefined;
  onChange: (text: string) => void;
  text: string;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const shown = draft ?? text;
  const isChanged = draft !== undefined && draft !== text;

  if (open) {
    return (
      <textarea
        aria-label={t("New text")}
        autoFocus
        className={cn(FIELD_CLASS, "ring-ring bg-background ring-2 outline-none")}
        maxLength={MAX_TEXT}
        onBlur={() => setOpen(false)}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            onChange(text);
            setOpen(false);
          }
        }}
        rows={1}
        value={shown}
      />
    );
  }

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

/** What a learner reads after picking that answer. */
function isAboutAnswer({ path, role }: EditableText): boolean {
  return role === "text" && path.includes("options");
}

/** One screen of a lesson: its words where a learner reads them, each one open to change. */
export function ScreenCard({
  canEdit,
  draft,
  onChange,
  screen,
}: {
  canEdit: boolean;
  draft: ScreenDraft;
  onChange: (line: EditableText, text: string) => void;
  screen: LessonScreen;
}) {
  const id = useId();

  return (
    <article
      aria-labelledby={id}
      className="flex scroll-mt-20 flex-col gap-4 rounded-2xl border p-5 leading-7 sm:p-7"
      id={screen.id}
    >
      {screen.texts.map((line, index) => {
        const key = toLineKey(line);

        const words =
          canEdit && line.canEdit ? (
            <EditableLine
              draft={draft[key]}
              onChange={(text) => onChange(line, text)}
              text={line.text}
            />
          ) : (
            <RichLine text={line.text} />
          );

        return (
          <div
            className={cn(
              "min-w-0 wrap-anywhere",
              ROLE_CLASS[line.role],
              isAboutAnswer(line) && "text-muted-foreground -mt-3 ps-6.5 text-sm leading-6",
            )}
            id={index === 0 ? id : undefined}
            key={key}
          >
            {line.role === "answer" ? (
              <span className="flex items-start gap-2.5">
                <AnswerMark correct={line.correct} />
                <span className="min-w-0 flex-1">{words}</span>
              </span>
            ) : (
              words
            )}
          </div>
        );
      })}
      {screen.picture && (
        // oxlint-disable-next-line next/no-img-element -- A stored lesson picture, already sized.
        <img
          alt={screen.picture.alt ?? ""}
          className="w-full rounded-xl border"
          src={screen.picture.url}
        />
      )}
    </article>
  );
}
