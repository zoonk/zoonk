import { findLanguage } from "@zoonk/core/library/activities/programs/program-languages";
import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import { type LineRange } from "@zoonk/utils/code-fence";
import { CodeFold } from "./code-fold";
import { codeIndent, deepestIndent, indentStep, wrapIndent } from "./code-indent";
import { CodeTokens } from "./code-tokens";
import { CONTINUATION_MARKS, SnippetContinuationMarks } from "./continuation-marks";
import { codeLineText, highlightCode } from "./highlight-code";
import { useSpokenCode } from "./spoken-code";

export { codeIndent, gluedIndent, ungluedIndent, wrapIndent } from "./code-indent";
export { CodeTokens, gluedTokens } from "./code-tokens";

/**
 * Code is set a step under the text around it, as a table is (`text-block`). Every character is one
 * column (`1ch`) wide and a field wraps where its mirror does, so neither takes the page's tracking
 * or `pretty` wrapping.
 */
export const CODE_TEXT = "text-start font-code text-block tracking-normal text-wrap [tab-size:4]";
export const CODE_EDITOR_TEXT =
  "text-start font-code text-sm leading-6 tracking-normal text-wrap [tab-size:4]";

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
const EDITABLE_CODE_CLASS =
  "bg-background ring-viz-accent/40 contrast-more:ring-viz-accent ring-1 ring-inset focus-within:ring-ring focus-within:ring-2";

const CODE_FOCUS_CLASS =
  "bg-viz-highlight-soft forced-bar shadow-[inset_3px_0_0_var(--color-viz-highlight)] forced-colors:ps-0.5";

export const MARKED_EDGE = "forced-bar rounded-none shadow-[inset_2px_0_0_var(--foreground)]";

/** One band across the lines that matter, their numbers included, so lines in a row read as one. */
export const MARKED_BAND =
  "bg-(--code-surface) [--code-surface:color-mix(in_oklab,var(--muted),var(--foreground)_9%)]";

export type CodeLineTone = "current" | "editable" | "error" | "plain";

const TONE_CLASS: Record<CodeLineTone, string | undefined> = {
  current: cn("rounded-l-none", CODE_FOCUS_CLASS),
  editable: EDITABLE_CODE_CLASS,
  error: "bg-destructive/10",
  plain: undefined,
};

/** Below this, a block wraps its lines; from it, they keep their shape and the block scrolls. */
const KEEPS_SHAPE = "@lg:whitespace-pre";

/**
 * A line, after its `number` when it has one. In a narrow block it wraps, its extra rows marked
 * under its number and starting two columns past the line's `indent`; in a wide one it keeps its
 * shape. Its `tone` starts after its number. `spoken` is what a screen reader says for it
 * (`useSpokenCode`), in place of its code; a line of fields leaves it out and labels its fields.
 */
export function CodeLine({
  aside,
  children,
  className,
  field = false,
  highlighted = false,
  indent,
  marked = false,
  number,
  spoken,
  tone = "plain",
  wraps = false,
  ...props
}: React.ComponentProps<"div"> & {
  /** At the end of its first row, clear of the code. */
  aside?: React.ReactNode;
  field?: boolean;
  highlighted?: boolean;
  indent?: number;
  marked?: boolean;
  number?: number;
  spoken?: string;
  tone?: CodeLineTone;
  /** In a wide block too. */
  wraps?: boolean;
}) {
  return (
    <div
      className={cn(
        "col-span-full grid grid-cols-subgrid items-start",
        marked && MARKED_BAND,
        className,
      )}
      data-slot="code-line"
      data-tone={tone}
      {...props}
    >
      {number !== undefined && <CodeLineNumber className={cn(field && "py-2.5")} number={number} />}

      <div
        aria-hidden={spoken === undefined ? undefined : true}
        className={cn(
          "col-start-2 row-start-1 min-w-0 rounded-lg px-1.5 wrap-anywhere whitespace-pre-wrap",
          field &&
            "focus-within:ring-ring focus-within:ring-2 focus-within:ring-inset [&:not(:has(textarea))]:py-2.5",
          !wraps && KEEPS_SHAPE,
          TONE_CLASS[tone],
          highlighted && CODE_FOCUS_CLASS,
          marked && MARKED_EDGE,
          aside && "pe-9",
        )}
      >
        <div className="relative" style={indent === undefined ? undefined : wrapIndent(indent)}>
          {children}
          {number === undefined && indent !== undefined && (
            <SnippetContinuationMarks indent={indent} />
          )}
        </div>
      </div>

      {aside && (
        <div className="col-start-2 row-start-1 flex h-lh items-center justify-self-end pe-1">
          {aside}
        </div>
      )}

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
 * does, their numbers staying put (`label` says what scrolls), unless it `wraps` in both. Code reads
 * left to right.
 */
export function CodeFrame({
  children,
  className,
  description,
  field = false,
  label,
  lines,
  variant = "inset",
  wraps = false,
}: {
  children: React.ReactNode;
  className?: string;
  description?: string;
  field?: boolean;
  label: string;
  lines: readonly string[];
  variant?: CodeFrameVariant;
  wraps?: boolean;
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
          // A share of its own width would count for nothing while that width is worked out.
          "grid w-full min-w-full grid-cols-[max-content_minmax(0,1fr)] @lg:[--code-indent-step:1ch]",
          !wraps && "@lg:w-max",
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
  /** What stands at the end of a line. */
  asides?: ReadonlyMap<number, React.ReactNode>;
  className?: string;
  code: string;
  /** The lines that stay folded until someone opens them. */
  folds?: readonly LineRange[];
  label: string;
  language: string | null;
  /** The lines that matter, which stand out. */
  marked?: readonly LineRange[];
  /** Off for a part of a file, whose lines have other numbers there. */
  numbered?: boolean;
  /** What a screen reader says for a line; given only where no translations load, such as Admin. */
  speakLine?: (text: string, number: number) => string;
  toneOf?: (lineNumber: number) => CodeLineTone;
  variant?: CodeFrameVariant;
  wraps?: boolean;
};

function TranslatedCodeListing(props: CodeListingProps) {
  const { line } = useSpokenCode();
  return <CodeListing {...props} speakLine={line} />;
}

export function CodeListing(props: CodeListingProps) {
  const {
    asides,
    className,
    code,
    folds = [],
    label,
    language,
    marked = [],
    numbered = true,
    speakLine,
    toneOf,
    variant,
    wraps,
  } = props;

  if (!speakLine) {
    return <TranslatedCodeListing {...props} />;
  }

  const lines = highlightCode(code, language);
  const texts = lines.map((tokens) => codeLineText(tokens));

  const rows = lines.map((tokens, index) => {
    const number = index + 1;
    const tone = toneOf?.(number) ?? "plain";
    const text = texts[index] ?? "";
    const key = `${index}:${text}`;

    return (
      <CodeLine
        aria-current={tone === "current" ? "step" : undefined}
        aside={asides?.get(number)}
        indent={codeIndent(text)}
        key={key}
        marked={marked.some(({ from, to }) => number >= from && number <= to)}
        number={numbered ? number : undefined}
        spoken={speakLine(text, number)}
        tone={tone}
        wraps={wraps}
      >
        <CodeTokens tokens={tokens} />
      </CodeLine>
    );
  });

  return (
    <CodeFrame
      className={className}
      description={findLanguage(language)?.name}
      label={label}
      lines={texts}
      variant={variant}
      wraps={wraps}
    >
      {rows.map((row, index) => {
        const fold = folds.find(({ from, to }) => index + 1 >= from && index + 1 <= to);

        if (!fold) {
          return row;
        }

        return (
          index + 1 === fold.from && (
            <CodeFold count={fold.to - fold.from + 1} key={fold.from}>
              {rows.slice(fold.from - 1, fold.to)}
            </CodeFold>
          )
        );
      })}
    </CodeFrame>
  );
}
