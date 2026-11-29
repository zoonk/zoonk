const TAB_SIZE = 4;

/** How many columns a line's leading spaces and tabs take. */
export function codeIndent(text: string): number {
  const leading = /^[ \t]*/u.exec(text)?.[0] ?? "";

  return leading
    .split("")
    .reduce(
      (column, character) =>
        character === "\t" ? column + TAB_SIZE - (column % TAB_SIZE) : column + 1,
      0,
    );
}

/**
 * The deepest line keeps this many columns for its code, unless that would leave its indentation
 * less than a third of the way across (large text in a narrow column).
 */
const CODE_ROOM = 10;
const MIN_INDENT_SHARE = "33.3333%";

/**
 * How wide one column of indentation is drawn in code whose deepest line is `deepest` columns in: a
 * character's width, narrowed only when the deepest line would leave too little room for its code
 * (`CODE_ROOM`), so every level keeps its own depth and a short word never splits.
 */
export function indentStep(deepest: number): string {
  return deepest > 0
    ? `min(1ch, calc(max(100% - ${CODE_ROOM}ch, ${MIN_INDENT_SHARE}) / ${deepest}))`
    : "1ch";
}

export function indentWidth(indent: number): string {
  return `calc(${indent} * var(--code-indent-step, 1ch))`;
}

/**
 * A line whose first `indent` characters are spaces starts its code, and every row it wraps to,
 * `indent` steps in (`indentStep`), its extra rows `hang` more columns in. Its spaces stay in the text,
 * as a field needs them, pulled back by their own width.
 */
export function wrapIndent(indent: number, hang = 0): React.CSSProperties | undefined {
  if (indent + hang === 0) {
    return undefined;
  }

  return {
    paddingInlineStart: `calc(${indentWidth(indent)} + ${hang}ch)`,
    textIndent: `-${indent + hang}ch`,
  };
}

/** The deepest indentation among `lines`, which sets their `indentStep`. */
export function deepestIndent(lines: readonly string[]): number {
  return Math.max(0, ...lines.map((line) => codeIndent(line)));
}
