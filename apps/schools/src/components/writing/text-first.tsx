"use client";

import { type TextToReadFirst } from "@zoonk/core/schools/writing/text-to-read-first";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useExtracted } from "next-intl";

/** One text to read before writing, with its author when somebody else wrote it. */
export function TextFirst({
  actions,
  language,
  linksToSource = false,
  text: { author, source, text, title },
}: {
  actions?: React.ReactNode;
  language?: string;
  /** For a teacher. A student is never sent to another site. */
  linksToSource?: boolean;
  text: TextToReadFirst;
}) {
  return (
    <article className="bg-muted/50 flex flex-col gap-2 rounded-2xl p-4" lang={language}>
      <header className="flex items-start justify-between gap-3">
        <h3 className="text-base font-medium text-pretty">{title}</h3>
        {actions}
      </header>
      <p className="text-base leading-7 wrap-anywhere whitespace-pre-line">{text}</p>
      {author && (
        <p className="text-muted-foreground text-sm">
          {source && linksToSource ? (
            <a
              className="underline underline-offset-2"
              href={source}
              rel="noreferrer"
              target="_blank"
            >
              {author}
            </a>
          ) : (
            author
          )}
        </p>
      )}
    </article>
  );
}

/** What was given to read, open until they start writing: then their own text is what they come for. */
export function TextsFirst({
  isOpen,
  linksToSource,
  texts,
}: {
  isOpen: boolean;
  linksToSource?: boolean;
  texts: readonly TextToReadFirst[];
}) {
  const t = useExtracted();

  if (texts.length === 0) {
    return null;
  }

  return (
    <QuietDisclosure
      defaultOpen={isOpen}
      label={t({ description: "Texts a student reads before they write.", message: "Read first" })}
    >
      <div className="max-w-column flex flex-col gap-3 pt-3">
        {texts.map((text) => (
          <TextFirst key={text.title} linksToSource={linksToSource} text={text} />
        ))}
      </div>
    </QuietDisclosure>
  );
}
