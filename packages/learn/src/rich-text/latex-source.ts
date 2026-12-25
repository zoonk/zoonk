const ENVIRONMENT = /(?<!\\)\\begin\s*\{/u;

/** A matrix or a system of equations, where a double backslash starts a new row. */
export function hasRows(text: string): boolean {
  return ENVIRONMENT.test(text);
}

/**
 * Structured AI responses can over-escape LaTeX commands (`\\rightarrow`), which KaTeX reads as
 * text. Over-escaping doubles `\begin` too, so beside a plain `\begin` it's a row break.
 */
export function normalizeLatexCommands(text: string) {
  return hasRows(text)
    ? text
    : text.replaceAll(/(?:\\\\){2}|\\\\[A-Za-z]+/gu, (escaped) =>
        escaped.slice(escaped.endsWith("\\") ? 2 : 1),
      );
}
