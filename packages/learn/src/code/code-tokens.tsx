import { Fragment } from "react";
import { BreakPoint, breaksBetween, withBreakPoints } from "./code-breaks";
import { gluedIndent, indentLength } from "./code-indent";
import { type CodeToken } from "./highlight-code";
import { type CodeTokenKind } from "./syntax-scanner";

const TOKEN_CLASSES: Record<CodeTokenKind, string> = {
  builtin: "text-viz-secondary-text",
  comment: "text-muted-foreground italic",
  keyword: "text-viz-accent-text",
  number: "text-viz-highlight-text",
  plain: "",
  string: "text-viz-highlight-text",
};

/** The runs cut at `at` characters into the line, a run split in two where the cut falls in it. */
function splitTokens(
  tokens: readonly CodeToken[],
  at: number,
): [readonly CodeToken[], readonly CodeToken[]] {
  const head: CodeToken[] = [];
  const tail: CodeToken[] = [];
  let start = 0;

  for (const token of tokens) {
    const cut = Math.min(Math.max(at - start, 0), token.text.length);
    start += token.text.length;

    if (cut > 0) {
      head.push({ ...token, text: token.text.slice(0, cut) });
    }

    if (cut < token.text.length) {
      tail.push({ ...token, text: token.text.slice(cut) });
    }
  }

  return [head, tail];
}

const CHARACTERS = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The first character as a reader sees it: a letter outside the BMP or one with its accents. */
function firstCharacterLength(text: string): number {
  return CHARACTERS.segment(text)[Symbol.iterator]().next().value?.segment.length ?? 0;
}

/** A field's runs as `gluedIndent` spells its text. */
export function gluedTokens(tokens: readonly CodeToken[]): readonly CodeToken[] {
  const glued = gluedIndent(tokens.map((token) => token.text).join(""));
  let start = 0;

  return tokens.map((token) => {
    const text = glued.slice(start, start + token.text.length);
    start += token.text.length;
    return { ...token, text };
  });
}

function Runs({
  after = "",
  field,
  tokens,
}: {
  after?: string;
  field: boolean;
  tokens: readonly CodeToken[];
}) {
  return tokens.map((token, index) => {
    const key = `${index}:${token.text}`;
    const before = index === 0 ? after : (tokens[index - 1]?.text ?? "");
    const breaksBefore = !field && breaksBetween(before, token.text);

    return (
      <Fragment key={key}>
        {breaksBefore && <BreakPoint />}
        <span className={TOKEN_CLASSES[token.kind]}>
          {token.kind === "plain" && !field ? withBreakPoints(token.text) : token.text}
        </span>
      </Fragment>
    );
  });
}

/**
 * A line's colored runs. Its indentation and first character never wrap apart, so a wrapped line's
 * first row is never empty. A `field`'s mirror wraps exactly where the field's own text does, so it
 * gets no extra break points, and its field glues its indentation itself (`gluedIndent`).
 */
export function CodeTokens({
  field = false,
  tokens,
}: {
  field?: boolean;
  tokens: readonly CodeToken[];
}) {
  if (tokens.length === 0) {
    return <span> </span>;
  }

  const text = tokens.map((token) => token.text).join("");
  const indent = indentLength(text);

  if (field || indent === 0) {
    return <Runs field={field} tokens={tokens} />;
  }

  const [head, tail] = splitTokens(tokens, indent + firstCharacterLength(text.slice(indent)));

  return (
    <>
      <span className="text-nowrap">
        <Runs field tokens={head} />
      </span>
      <Runs after={head.at(-1)?.text} field={false} tokens={tail} />
    </>
  );
}
