import { cn } from "@zoonk/ui/lib/utils";
import { RichTable } from "../_components/rich-table";
import { useAppLocale } from "../_utils/locale";
import { CodeBlock } from "../code/code-listing";
import { ProgramOutput, isProgramOutputFence } from "../code/program-output";
import {
  type RichInlineSegment,
  RichInlineSegments,
  type RichMarkStyle,
} from "./rich-inline-segments";
import { type RichBlock, markRichBlocks, parseRichBlocks } from "./rich-text-parser";
import { speakSegments } from "./rich-text-speech";
import { typesetNumbers, typesetProse } from "./rich-text-typography";
import { SpokenMath } from "./spoken-math";
import { useMathWords } from "./use-spoken-text";

export function typesetLessonText({
  locale,
  segments,
}: {
  locale: string;
  segments: RichInlineSegment[];
}): RichInlineSegment[] {
  return typesetProse({ locale, segments, typeset: (text) => typesetNumbers({ locale, text }) });
}

function typesetBlock({ block, locale }: { block: RichBlock; locale: string }): RichBlock {
  const each = (segments: RichInlineSegment[]) => typesetLessonText({ locale, segments });

  switch (block.kind) {
    case "code":
      return block;
    case "list":
      return { ...block, items: block.items.map((item) => each(item)) };
    case "table":
      return {
        ...block,
        header: block.header.map((cell) => each(cell)),
        rows: block.rows.map((row) => row.map((cell) => each(cell))),
      };
    case "paragraph":
      return { ...block, lines: block.lines.map((line) => each(line)) };
    default:
      throw new Error("Unknown rich text block.");
  }
}

function RichTableBlock({ block }: { block: Extract<RichBlock, { kind: "table" }> }) {
  const words = useMathWords();

  return (
    // Padding, not margin: in the lesson's block flow a margin would collapse into the paragraph's.
    <div className="min-w-0 py-1.5">
      <RichTable
        align={block.align}
        header={block.header}
        label={block.header.map((cell) => speakSegments({ segments: cell, words })).join(", ")}
        renderCell={(cell) => <RichInlineSegments segments={cell} />}
        rows={block.rows}
      />
    </div>
  );
}

function RichBlockView({
  block,
  markStyle,
  paragraphTag,
  htmlFor,
}: {
  block: RichBlock;
  htmlFor?: string;
  markStyle?: RichMarkStyle;
  paragraphTag: "p" | "h1" | "h2" | "h3" | "label";
}) {
  if (block.kind === "table") {
    return <RichTableBlock block={block} />;
  }

  if (block.kind === "code") {
    if (isProgramOutputFence(block.language)) {
      return <ProgramOutput className="bg-muted rounded-xl px-3 py-2.5" text={block.code} />;
    }

    return <CodeBlock code={block.code} language={block.language} />;
  }

  if (block.kind === "list") {
    const List = block.start === null ? "ul" : "ol";

    return (
      <List
        className={cn(
          "flex flex-col gap-1.5 ps-6",
          block.start === null ? "list-disc" : "list-decimal",
        )}
        start={block.start ?? undefined}
      >
        {block.items.map((item, index) => {
          const key = `item-${index}`;

          return (
            <li className="ps-1" key={key}>
              <RichInlineSegments markStyle={markStyle} segments={item} />
            </li>
          );
        })}
      </List>
    );
  }

  const Paragraph = paragraphTag;

  const lines = block.lines.map((line, index) => {
    const key = `line-${index}`;

    return (
      <span className="block" key={key}>
        <RichInlineSegments markStyle={markStyle} segments={line} />
      </span>
    );
  });

  return (
    <Paragraph htmlFor={htmlFor}>
      {paragraphTag === "p" ? lines : <SpokenMath>{lines}</SpokenMath>}
    </Paragraph>
  );
}

/** The size a lesson's own text reads at, in the player and wherever a page quotes a lesson. */
export const LESSON_BODY_CLASS = "text-foreground text-lg leading-relaxed";

export function RichTextBlocks({
  className,
  htmlFor,
  locale,
  mark,
  markStyle,
  paragraphTag = "p",
  text,
}: {
  className?: string;
  htmlFor?: string;
  locale?: string;
  /** A quote of the text to mark where it first appears. */
  mark?: string | null;
  markStyle?: RichMarkStyle;
  paragraphTag?: "p" | "h1" | "h2" | "h3" | "label";
  text: string;
}) {
  const appLocale = useAppLocale();
  const blocks = parseRichBlocks(text);

  return (
    <div
      className={cn("flex max-w-full min-w-0 flex-col gap-3", className)}
      data-slot="lesson-rich-text"
    >
      {(mark ? markRichBlocks(blocks, mark) : blocks).map((block, index) => {
        const key = `${block.kind}-${index}`;

        return (
          <RichBlockView
            block={typesetBlock({ block, locale: locale ?? appLocale })}
            key={key}
            markStyle={markStyle}
            paragraphTag={paragraphTag}
            htmlFor={htmlFor}
          />
        );
      })}
    </div>
  );
}
