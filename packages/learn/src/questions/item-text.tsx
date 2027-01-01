import { type LessonVisual as LessonVisualData } from "@zoonk/core/library/steps/contract/step-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { readWholeCodeFence } from "@zoonk/utils/code-fence";
import { Fragment } from "react";
import { RichTable } from "../_components/rich-table";
import { useAppLocale } from "../_utils/locale";
import { CodeBlock } from "../code/code-block";
import { CodeSnippet } from "../code/code-snippet";
import { type RichInlineSegment, RichInlineSegments } from "../rich-text/rich-inline-segments";
import { RichTextBlocks } from "../rich-text/rich-text-blocks";
import { speakSegments } from "../rich-text/rich-text-speech";
import { typesetNumbers, typesetProse } from "../rich-text/rich-text-typography";
import { SpokenMath } from "../rich-text/spoken-math";
import { useMathWords } from "../rich-text/use-spoken-text";
import { LessonVisual } from "../visuals/lesson-visual";
import { type ItemTextBlock, parseItemLine, parseItemText } from "./_utils/item-text";
import { QUESTION_FOCUS_CLASS } from "./focus-question";
import { ItemPicture, type ItemPictureData } from "./item-picture";

type ItemTable = Extract<ItemTextBlock, { kind: "table" }>;

/** Keep a question's own digits as written, including codes and IDs. */
function useQuestionTypesetting(language?: string) {
  const appLocale = useAppLocale();
  const locale = language ?? appLocale;

  return (segments: RichInlineSegment[]) =>
    typesetProse({
      locale,
      segments,
      typeset: (text) => typesetNumbers({ group: false, locale, text }),
    });
}

function ItemParagraph({ lines, locale }: { lines: RichInlineSegment[][]; locale?: string }) {
  const typeset = useQuestionTypesetting(locale);

  return (
    <p>
      {lines.map((line, index) => {
        const key = `line-${index}`;

        return (
          <Fragment key={key}>
            {index > 0 && <br />}
            <RichInlineSegments segments={typeset(line)} />
          </Fragment>
        );
      })}
    </p>
  );
}

function ItemTableView({ locale, table }: { locale?: string; table: ItemTable }) {
  const words = useMathWords();
  const typeset = useQuestionTypesetting(locale);

  return (
    <RichTable
      align={table.align}
      header={table.header}
      label={table.header.map((cell) => speakSegments({ segments: cell, words })).join(", ")}
      renderCell={(cell) => <RichInlineSegments segments={typeset(cell)} />}
      rows={table.rows}
    />
  );
}

export function ItemText({
  className,
  locale,
  text,
}: {
  className?: string;
  locale?: string;
  text: string;
}) {
  return (
    <div
      className={cn("flex min-w-0 flex-col gap-3", QUESTION_FOCUS_CLASS, className)}
      data-slot="item-text"
    >
      {parseItemText(text).map((block, index) => {
        const key = `${block.kind}-${index}`;

        if (block.kind === "code") {
          return <CodeBlock key={key} {...block} />;
        }

        return block.kind === "table" ? (
          <ItemTableView key={key} locale={locale} table={block} />
        ) : (
          <ItemParagraph key={key} locale={locale} lines={block.lines} />
        );
      })}
    </div>
  );
}

/**
 * One element, so a flex parent such as an answer option wraps the line as text instead of stacking
 * each styled word. A line usually names a control (an option, a pair, a step), so its formulas
 * read in words. A line that is one code block, such as an option that is a program, shows it as
 * code.
 */
export function ItemLine({ locale, text }: { locale?: string; text: string }) {
  const typeset = useQuestionTypesetting(locale);
  const code = readWholeCodeFence(text);

  if (code) {
    return <CodeSnippet code={code.code} language={code.language} />;
  }

  return (
    <SpokenMath>
      <RichInlineSegments segments={typeset(parseItemLine(text))} />
    </SpokenMath>
  );
}

export function ItemSupport({
  className,
  context,
  image,
  locale,
  visual,
}: {
  className?: string;
  context: string | null;
  image: ItemPictureData | null;
  locale?: string;
  visual: LessonVisualData | null;
}) {
  return (
    <>
      {context && (
        <ItemText
          className={cn("text-reading leading-relaxed", className)}
          locale={locale}
          text={context}
        />
      )}
      {image && <ItemPicture image={image} />}
      <LessonVisual compact visual={visual} />
    </>
  );
}

export function ItemStem({
  text,
  locale,
  heading = false,
}: {
  text: string;
  locale?: string;
  heading?: false | "h1" | "h2";
}) {
  return <RichTextBlocks locale={locale} paragraphTag={heading || "p"} text={text} />;
}
