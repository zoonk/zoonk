import { cn } from "@zoonk/ui/lib/utils";
import { codeIndent, deepestIndent, indentStep, wrapIndent } from "./code-indent";
import { CODE_TEXT } from "./code-listing";
import { CodeTokens } from "./code-tokens";
import { SnippetContinuationMarks } from "./continuation-marks";
import { type CodeToken, codeLineText, highlightCode } from "./highlight-code";
import { useSpokenCode } from "./spoken-code";

/** A line with no number, its extra rows indented after an arrow. */
export function SnippetLine({
  before,
  className,
  tokens,
  ...props
}: React.ComponentProps<"span"> & {
  /** What stands before its code without being part of it, such as a terminal's `$`. */
  before?: React.ReactNode;
  tokens: readonly CodeToken[];
}) {
  const indent = codeIndent(codeLineText(tokens));

  return (
    <span
      className={cn("relative block wrap-anywhere whitespace-pre-wrap", className)}
      style={wrapIndent(indent)}
      {...props}
    >
      {before}
      <CodeTokens tokens={tokens} />
      <SnippetContinuationMarks indent={indent} />
    </span>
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

        return (
          <SnippetLine aria-hidden="true" data-slot="code-snippet-line" key={key} tokens={tokens} />
        );
      })}
    </span>
  );
}
