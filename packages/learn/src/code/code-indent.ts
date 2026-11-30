const TAB_SIZE = 4;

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

const NO_BREAK_SPACE = "\u00A0";
const INDENT = /^[ \t]*/u;
const GLUED_INDENT = /^[ \t\u00A0]*/u;

/**
 * A field's line with its leading spaces as no-break spaces, one for one, so it never wraps between
 * its indentation and its code: its first row keeps its first word, which breaks inside itself when
 * it can't fit. `ungluedIndent` turns them back into the spaces the learner typed.
 */
export function gluedIndent(text: string): string {
  return text.replace(INDENT, (indent) => indent.replaceAll(" ", NO_BREAK_SPACE));
}

export function ungluedIndent(text: string): string {
  return text.replace(GLUED_INDENT, (indent) => indent.replaceAll(NO_BREAK_SPACE, " "));
}

export function indentLength(text: string): number {
  return INDENT.exec(text)?.[0].length ?? 0;
}

export function deepestIndent(lines: readonly string[]): number {
  return Math.max(0, ...lines.map((line) => codeIndent(line)));
}
