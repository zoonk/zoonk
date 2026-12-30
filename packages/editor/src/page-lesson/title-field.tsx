"use client";

import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { FieldError } from "@zoonk/ui/components/field";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { useExtracted } from "next-intl";
import { TheirChange } from "../changes/their-change";
import { type Theirs } from "./line-field";

/** The lesson's name, which is the page's title and is typed over in place. */
export function TitleField({
  disabled,
  language,
  onChange,
  problem,
  theirs,
  value,
}: {
  disabled: boolean;
  language: string;
  onChange: (title: string) => void;
  problem?: string;
  theirs: Theirs;
  value: string;
}) {
  const t = useExtracted();

  const field = {
    onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) =>
      onChange(event.target.value.replaceAll("\n", " ")),
    value,
  };

  const kept = useKeptTyping(field);

  return (
    <div className="flex flex-col gap-2">
      <h1>
        <textarea
          aria-invalid={problem ? true : undefined}
          aria-label={t({ description: "The name of a lesson.", message: "Name of the lesson" })}
          className="text-title hover:bg-muted/60 focus-visible:ring-ring/50 aria-invalid:ring-destructive -mx-2 -my-1 field-sizing-content w-[calc(100%+1rem)] resize-none rounded-lg px-2 py-1 text-balance outline-none focus-visible:ring-3 aria-invalid:ring-1 max-sm:text-xl"
          disabled={disabled}
          lang={language}
          maxLength={PAGE_LESSON_LIMITS.title}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
          rows={1}
          {...field}
          {...kept}
        />
      </h1>
      {problem && <FieldError>{problem}</FieldError>}
      {theirs && (
        <TheirChange
          onTake={() => {
            onChange(theirs.words);
            theirs.forget();
          }}
          words={theirs.words}
        />
      )}
    </div>
  );
}
