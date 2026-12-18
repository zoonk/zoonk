import { findLanguage } from "@zoonk/core/library/activities/programs/program-languages";
import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { withWordBreakPoints } from "./code-breaks";
import { codeIndent, deepestIndent, indentStep, indentWidth, wrapIndent } from "./code-indent";
import { CodeTokens, gluedTokens } from "./code-tokens";
import { codeLineText, highlightCode } from "./highlight-code";
import { useSpokenCode } from "./spoken-code";

export { codeIndent, gluedIndent, ungluedIndent, wrapIndent } from "./code-indent";
export { CodeTokens, gluedTokens } from "./code-tokens";

/**
 * Code is set a step under the text around it, as a table is (`text-block`). Every character is one
 * column (`1ch`) wide and a field wraps where its mirror does, so neither takes the page's tracking
 * or `pretty` wrapping.
 */
const CODE_TEXT = "font-mono text-block tracking-normal text-wrap [tab-size:4]";
export const CODE_EDITOR_TEXT =
  "font-mono text-sm leading-6 tracking-normal text-wrap [tab-size:4]";

const CONTINUATION_ARROW =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 10 5 5-5 5"/><path d="M4 4v7a4 4 0 0 0 4 4h12"/></svg>';

// One arrow per extra row a wrapped line takes.
const CONTINUATION_MARKS = {
  maskImage: `url("data:image/svg+xml,${encodeURIComponent(CONTINUATION_ARROW)}")`,
  maskPosition: "right top",
  maskRepeat: "repeat-y",
  maskSize: "0.75em 1lh",
} satisfies React.CSSProperties;

/**
 * A snippet's line has no number to carry its arrows, so they sit where its extra rows hang in,
 * at the line's own indentation, before the row's code.
 */
function SnippetContinuationMarks({ indent }: { indent: number }) {
  return (
    <span
      className="text-muted-foreground absolute top-[1lh] bottom-0 w-[0.75em] bg-current"
      data-slot="code-wrap-marks"
      style={{
        ...CONTINUATION_MARKS,
        insetInlineStart: indentWidth(indent),
        maskPosition: "left top",
      }}
    />
  );
}

/**
 * A line's number, in a column that stays put while the code scrolls sideways under it, on the
 * code's own ground (`--code-surface`).
 */
export function CodeLineNumber({
  className,
  number,
  style,
}: {
  className?: string;
  number: number;
  style?: React.CSSProperties;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "text-muted-foreground sticky left-0 z-10 col-start-1 flex w-(--code-gutter) flex-col self-stretch bg-(--code-surface) pr-1.5 text-right tabular-nums select-none",
        className,
      )}
      style={style}
    >
      {number}
      <span className="flex-1 bg-current" style={CONTINUATION_MARKS} />
    </span>
  );
}

/** The outline of code the learner types in, which their typing turns into a focus ring. */
export const EDITABLE_CODE_CLASS =
  "bg-background ring-viz-accent/40 contrast-more:ring-viz-accent ring-1 ring-inset focus-within:ring-ring focus-within:ring-2";

export const CODE_FOCUS_CLASS =
  "bg-viz-highlight-soft shadow-[inset_3px_0_0_var(--color-viz-highlight)]";

export type CodeLineTone = "current" | "editable" | "error" | "plain";

/** Below this, a block wraps its lines; from it, they keep their shape and the block scrolls. */
const KEEPS_SHAPE = "@lg:whitespace-pre";

const LINE_TEXT = "col-start-2 min-w-0 px-1.5 wrap-anywhere whitespace-pre-wrap";

/** A field's line as plain words, unseen, which only takes up the rows it would wrap to. */
function UnseenFieldLine({ className, text }: { className?: string; text: string }) {
  return (
    <div aria-hidden="true" className={cn(LINE_TEXT, "invisible py-2.5", KEEPS_SHAPE, className)}>
      <div style={wrapIndent(codeIndent(text))}>
        <CodeTokens field tokens={gluedTokens([{ kind: "plain", text }])} />
      </div>
    </div>
  );
}

/**
 * A numbered line. In a narrow block it wraps, its extra rows marked under its number and starting
 * two columns past the line's `indent`; in a wide one it keeps its shape. Its `tone` starts after its number.
 * `spoken` is what a screen reader says for it (`useSpokenCode`), in place of its code; a line of
 * fields leaves it out and labels its fields. A field line with `room` is as tall as the taller of
 * the line it shows and `other`, so it can turn into that line without moving the lines under it.
 */
export function CodeLine({
  children,
  className,
  field = false,
  highlighted = false,
  indent,
  number,
  room,
  spoken,
  tone = "plain",
  ...props
}: React.ComponentProps<"div"> & {
  field?: boolean;
  highlighted?: boolean;
  indent?: number;
  number: number;
  room?: { other: string; shown: string };
  spoken?: string;
  tone?: CodeLineTone;
}) {
  return (
    <div
      className={cn(
        "col-span-full grid grid-cols-subgrid items-start",
        room && "grid-rows-[auto_1fr]",
        className,
      )}
      data-slot="code-line"
      data-tone={tone}
      {...props}
    >
      <CodeLineNumber className={cn(field && "py-2.5", room && "row-start-1")} number={number} />

      {room && <UnseenFieldLine className="row-start-1" text={room.shown} />}
      {room && <UnseenFieldLine className="row-span-2 row-start-1" text={room.other} />}

      <div
        aria-hidden={spoken === undefined ? undefined : true}
        className={cn(
          LINE_TEXT,
          "rounded-lg",
          field &&
            "focus-within:ring-ring focus-within:ring-2 focus-within:ring-inset [&:not(:has(textarea))]:py-2.5",
          KEEPS_SHAPE,
          room && "row-span-2 row-start-1 self-stretch",
          tone === "current" && "rounded-l-none",
          tone === "editable" && EDITABLE_CODE_CLASS,
          tone === "error" && "bg-destructive/10",
          (tone === "current" || highlighted) && CODE_FOCUS_CLASS,
        )}
      >
        <div style={indent === undefined ? undefined : wrapIndent(indent)}>{children}</div>
      </div>

      {spoken !== undefined && <span className="sr-only select-none">{spoken}</span>}
    </div>
  );
}

/**
 * Where code sits: `inset` flush in an activity's card, its lines reaching a little past the card's
 * content so a line's tone has room; `panel` on its own muted panel, in text.
 */
type CodeFrameVariant = "inset" | "panel";

const CODE_SURFACE: Record<CodeFrameVariant, string> = {
  inset: "var(--background)",
  panel: "var(--muted)",
};

/**
 * The code's `lines`, which wrap in a narrow block and scroll sideways in a wide one, as a table
 * does, their numbers staying put (`label` says what scrolls). Code reads left to right.
 */
export function CodeFrame({
  children,
  className,
  description,
  field = false,
  label,
  lines,
  variant = "inset",
}: {
  children: React.ReactNode;
  className?: string;
  description?: string;
  field?: boolean;
  label: string;
  lines: readonly string[];
  variant?: CodeFrameVariant;
}) {
  const style: React.CSSProperties & Record<`--${string}`, string> = {
    "--code-gutter": `calc(${String(lines.length).length}ch + 0.375rem)`,
    "--code-indent-step": indentStep(deepestIndent(lines)),
    "--code-surface": CODE_SURFACE[variant],
  };

  return (
    <SidewaysScroll
      className={cn(
        "@container [--scroll-fade-x-inset:var(--code-gutter)]",
        field ? CODE_EDITOR_TEXT : CODE_TEXT,
        variant === "inset" && "-mx-2 pl-2",
        variant === "panel" && "bg-muted text-foreground rounded-xl pl-3 font-normal not-italic",
        className,
      )}
      data-variant={variant}
      description={description}
      dir="ltr"
      label={label}
      style={style}
      translate="no"
    >
      <div
        className={cn(
          "grid w-full min-w-full grid-cols-[max-content_minmax(0,1fr)] @lg:w-max",
          variant === "inset" ? "pr-2 pb-1" : "py-1.5 pr-1.5",
        )}
        data-slot="code-lines"
      >
        {children}
      </div>
    </SidewaysScroll>
  );
}

type CodeListingProps = {
  code: string;
  label: string;
  language: string | null;
  /** What a screen reader says for a line; given only where no translations load, such as Admin. */
  speakLine?: (text: string, number: number) => string;
  toneOf?: (lineNumber: number) => CodeLineTone;
  variant?: CodeFrameVariant;
};

function TranslatedCodeListing(props: CodeListingProps) {
  const { line } = useSpokenCode();
  return <CodeListing {...props} speakLine={line} />;
}

export function CodeListing(props: CodeListingProps) {
  const { code, label, language, speakLine, toneOf, variant } = props;

  if (!speakLine) {
    return <TranslatedCodeListing {...props} />;
  }

  const lines = highlightCode(code, language);
  const texts = lines.map((tokens) => codeLineText(tokens));

  return (
    <CodeFrame
      description={findLanguage(language)?.name}
      label={label}
      lines={texts}
      variant={variant}
    >
      {lines.map((tokens, index) => {
        const tone = toneOf?.(index + 1) ?? "plain";
        const text = texts[index] ?? "";
        const key = `${index}:${text}`;

        return (
          <CodeLine
            aria-current={tone === "current" ? "step" : undefined}
            indent={codeIndent(text)}
            key={key}
            number={index + 1}
            spoken={speakLine(text, index + 1)}
            tone={tone}
          >
            <CodeTokens tokens={tokens} />
          </CodeLine>
        );
      })}
    </CodeFrame>
  );
}

/**
 * Code inside something the learner presses or reads in one line, such as an answer option: no
 * scroller and no line numbers, each line wrapped with its extra rows indented after an arrow, as a
 * block marks them under its numbers. Spans, so it fits inside a button or a sentence. Its lines
 * are its own children, so an option can lay them out with its tag.
 */
export function CodeSnippet({ code, language }: { code: string; language: string | null }) {
  const { snippet } = useSpokenCode();
  const lines = highlightCode(code, language);

  const step: Record<`--${string}`, string> = {
    "--code-indent-step": indentStep(deepestIndent(lines.map((tokens) => codeLineText(tokens)))),
  };

  return (
    <span
      className={cn(
        CODE_TEXT,
        "inline-block max-w-full text-start align-baseline font-normal not-italic",
      )}
      data-slot="code-snippet"
      dir="ltr"
      style={step}
      translate="no"
    >
      <span className="sr-only select-none">{snippet(code)}</span>

      {lines.map((tokens, index) => {
        const key = `${index}:${codeLineText(tokens)}`;
        const indent = codeIndent(codeLineText(tokens));

        return (
          <span
            aria-hidden="true"
            className="relative block wrap-anywhere whitespace-pre-wrap"
            data-slot="code-snippet-line"
            key={key}
            style={wrapIndent(indent)}
          >
            <CodeTokens tokens={tokens} />
            <SnippetContinuationMarks indent={indent} />
          </span>
        );
      })}
    </span>
  );
}

/**
 * Code inside a sentence. A word of it short enough to fit on a line moves to the next one whole;
 * a longer one splits where a code line would, its pieces ending flush with the column.
 */
export function InlineCode({ children }: { children: React.ReactNode }) {
  const chip = (
    <code
      className="bg-muted text-foreground rounded-sm box-decoration-clone px-0.5 py-0.5 font-mono text-[0.85em] leading-tight wrap-anywhere whitespace-pre-wrap"
      translate="no"
    >
      {typeof children === "string" ? withWordBreakPoints(children) : children}
    </code>
  );

  return typeof children === "string" && children.length <= 24 && children.includes(" ") ? (
    <span className="inline-block max-w-full">{chip}</span>
  ) : (
    chip
  );
}

export function CodeBlock({ code, language }: { code: string; language: string | null }) {
  const t = useExtracted();

  return (
    <CodeListing
      code={code}
      label={t({
        description:
          "Name of a block of program code in a lesson or a question, read by screen readers.",
        message: "Code",
      })}
      language={language}
      variant="panel"
    />
  );
}
