import { indentWidth } from "./code-indent";

const CONTINUATION_ARROW =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 10 5 5-5 5"/><path d="M4 4v7a4 4 0 0 0 4 4h12"/></svg>';

// One arrow per extra row a wrapped line takes.
export const CONTINUATION_MARKS = {
  maskImage: `url("data:image/svg+xml,${encodeURIComponent(CONTINUATION_ARROW)}")`,
  maskPosition: "right top",
  maskRepeat: "repeat-y",
  maskSize: "0.75em 1lh",
} satisfies React.CSSProperties;

/**
 * A snippet's line has no number to carry its arrows, so they sit where its extra rows hang in,
 * at the line's own indentation, before the row's code.
 */
export function SnippetContinuationMarks({ indent }: { indent: number }) {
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
