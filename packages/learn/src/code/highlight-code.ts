import { type CodeTokenKind, syntaxScanner } from "./syntax-scanner";

export type CodeToken = { kind: CodeTokenKind; text: string };

export function codeLineText(tokens: readonly CodeToken[]): string {
  return tokens.map((token) => token.text).join("");
}

const SPACE = /\s+/uy;
type Scanner = ReturnType<typeof syntaxScanner>;

/** A name after a dot is a property (`console.log`, `user.type`), never a keyword. */
function wordKind({
  code,
  index,
  language,
  word,
}: {
  code: string;
  index: number;
  language: Scanner;
  word: string;
}): CodeTokenKind {
  const name = language.ignoreCase ? word.toLowerCase() : word;

  if (code[index - 1] === ".") {
    return "plain";
  }

  if (language.keywords.has(name)) {
    return "keyword";
  }

  return language.builtins.has(name) ? "builtin" : "plain";
}

function tokenAt(code: string, index: number, language: Scanner): CodeToken {
  SPACE.lastIndex = index;
  const space = SPACE.exec(code)?.[0];

  if (space) {
    return { kind: "plain", text: space };
  }

  const position = { code, index };

  for (const rule of language.rules) {
    const text = rule.match(position);

    if (text) {
      const kind =
        rule.kind === "word" ? wordKind({ code, index, language, word: text }) : rule.kind;

      return { kind, text };
    }
  }

  return { kind: "plain", text: code.charAt(index) };
}

function tokenize(code: string, language: Scanner): CodeToken[] {
  const tokens: CodeToken[] = [];
  const position = { index: 0 };

  while (position.index < code.length) {
    const token = tokenAt(code, position.index, language);
    const last = tokens.at(-1);

    if (last?.kind === token.kind) {
      last.text += token.text;
    } else {
      tokens.push(token);
    }

    position.index += token.text.length;
  }

  return tokens;
}

function splitLines(tokens: readonly CodeToken[]): CodeToken[][] {
  const position: { line: CodeToken[] } = { line: [] };
  const lines = [position.line];

  for (const token of tokens) {
    for (const [index, text] of token.text.split("\n").entries()) {
      if (index > 0) {
        position.line = [];
        lines.push(position.line);
      }

      if (text) {
        position.line.push({ kind: token.kind, text });
      }
    }
  }

  return lines;
}

/**
 * The program's lines, each as its colored runs, with every character kept as written. It scans
 * tokens without parsing the language, which is enough for the short programs lessons show; a
 * comment or string that spans lines colors each of them. `language` is a fence's name for it, or
 * null when it has none.
 */
export function highlightCode(code: string, language: string | null): CodeToken[][] {
  return splitLines(tokenize(code, syntaxScanner(language)));
}
