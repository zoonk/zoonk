import { cn } from "@zoonk/ui/lib/utils";
import { isProgramOutput } from "@zoonk/utils/code-fence";
import { RichTable } from "../_components/rich-table";
import { useAppLocale } from "../_utils/locale";
import { CodeBlock } from "../code/code-block";
import { PlainCode } from "../code/plain-code";
import { readCommands } from "../code/read-commands";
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

/** What a terminal prints goes with the commands right above it. */
function joinOutputs(blocks: readonly RichBlock[]): { block: RichBlock; output: string | null }[] {
  const findOutput = (index: number) => {
    const block = blocks[index];
    const above = blocks[index - 1];

    return block?.kind === "code" &&
      isProgramOutput(block) &&
      above?.kind === "code" &&
      readCommands(above)
      ? block.code
      : null;
  };

  return blocks.flatMap((block, index) =>
    findOutput(index) === null ? [{ block, output: findOutput(index + 1) }] : [],
  );
}

function RichBlockView({
  block,
  canCopy,
  isPlain,
  markStyle,
  output,
  paragraphTag,
}: {
  block: RichBlock;
  canCopy: boolean;
  isPlain: boolean;
  markStyle?: RichMarkStyle;
  output: string | null;
  paragraphTag: "p" | "h1" | "h2" | "h3";
}) {
  if (block.kind === "table") {
    return <RichTableBlock block={block} />;
  }

  if (block.kind === "code") {
    return isPlain ? (
      <PlainCode {...block} />
    ) : (
      <CodeBlock {...block} canCopy={canCopy} output={output} />
    );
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

  return <Paragraph>{paragraphTag === "p" ? lines : <SpokenMath>{lines}</SpokenMath>}</Paragraph>;
}

/** The size a lesson's own text reads at, in the player and wherever a page quotes a lesson. */
export const LESSON_BODY_CLASS = "text-foreground text-lg leading-relaxed";

export function RichTextBlocks({
  canCopy = false,
  className,
  isPlain = false,
  locale,
  mark,
  markStyle,
  paragraphTag = "p",
  text,
}: {
  /** Its code has a button that copies it, for what someone takes to their own editor. */
  canCopy?: boolean;
  className?: string;
  /** Its code wraps in one color, for paper and for whatever reads a page without its styles. */
  isPlain?: boolean;
  locale?: string;
  /** A quote of the text to mark where it first appears. */
  mark?: string | null;
  markStyle?: RichMarkStyle;
  paragraphTag?: "p" | "h1" | "h2" | "h3";
  text: string;
}) {
  const appLocale = useAppLocale();
  const read = parseRichBlocks(text);
  const blocks = mark ? markRichBlocks(read, mark) : read;
  const drawn = isPlain ? blocks.map((block) => ({ block, output: null })) : joinOutputs(blocks);

  return (
    <div
      className={cn("flex max-w-full min-w-0 flex-col gap-3", className)}
      data-slot="lesson-rich-text"
    >
      {drawn.map(({ block, output }, index) => {
        const key = `${block.kind}-${index}`;

        return (
          <RichBlockView
            block={typesetBlock({ block, locale: locale ?? appLocale })}
            canCopy={canCopy}
            isPlain={isPlain}
            key={key}
            markStyle={markStyle}
            output={output}
            paragraphTag={paragraphTag}
          />
        );
      })}
    </div>
  );
}
