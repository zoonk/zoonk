import { findLanguage } from "@zoonk/core/library/activities/programs/program-languages";
import {
  type SyntaxProfile,
  type SyntaxString,
} from "@zoonk/core/library/activities/programs/syntax-profile";

export type CodeTokenKind = "builtin" | "comment" | "keyword" | "number" | "plain" | "string";

type Position = { code: string; index: number };
type Match = (position: Position) => string | undefined;
type Rule = { kind: CodeTokenKind | "word"; match: Match };

type Scanner = {
  builtins: ReadonlySet<string>;
  ignoreCase: boolean;
  keywords: ReadonlySet<string>;
  rules: readonly Rule[];
};

function sticky(pattern: RegExp): Match {
  return ({ code, index }) => {
    pattern.lastIndex = index;
    return pattern.exec(code)?.[0];
  };
}

const NUMBER = sticky(/(?:0x[\da-f]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?)/iuy);
const WORD = sticky(/[$\p{L}_][\p{L}\p{N}_$]*/uy);
const CSS_NUMBER = sticky(/-?(?:\d+(?:\.\d+)?|\.\d+)(?:%|[a-z]+)?/iuy);
const CSS_WORD = sticky(/[\p{L}_-][\p{L}\p{N}_-]*/uy);
const HYPHENATED_WORD = sticky(/[\p{L}_][\p{L}\p{N}_]*(?:-[\p{L}\p{N}_]+)*/uy);
const MARKUP_TAG = sticky(/(?<=<\/?)[A-Za-z][\w:.-]*/uy);
const matchSingleQuotedChar = sticky(/'(?:\\.|[^'\\\n])'/uy);
/** A quote right after a value is an operator, such as a transpose (`A'`), not a string's start. */
const attachedQuote = sticky(/(?<=[\p{L}\p{N}_)\].])'/uy);
/** A `#` inside a word or a variable (`$#`, `${#name}`, `$#items`) is part of it, not a comment. */
const attachedHash = sticky(/(?<=[\p{L}\p{N}_)\]${])#/uy);
const MAX_SINGLE_CODE_UNIT = 65_535;
const LINE_TERMINATOR = /[\n\r\u2028\u2029]/u;

const KNOWN_REQUIREMENTS = new Set([
  "attachedMarks",
  "cDirective",
  "css",
  "hyphenatedWords",
  "markup",
  "php",
  "plain",
  "singleQuotedChar",
]);

const PLAIN: Scanner = { builtins: new Set(), ignoreCase: false, keywords: new Set(), rules: [] };

const FALLBACK: Scanner = {
  ...PLAIN,
  rules: [
    {
      kind: "comment",
      match: sticky(/(?<!:)\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|(?<!\S)(?:#|--)(?=[ \t])[^\n]*/uy),
    },
    {
      kind: "string",
      match: sticky(/(?<![\p{L}\p{N}])(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/uy),
    },
    { kind: "number", match: NUMBER },
    { kind: "word", match: WORD },
  ],
};

function commentRule(profile: SyntaxProfile, required: ReadonlySet<string>): Rule {
  const blockComments = profile.blockComments.toSorted((a, b) => b.open.length - a.open.length);

  return {
    kind: "comment",
    match: ({ code, index }) => {
      const block = blockComments.find(({ open }) => code.startsWith(open, index));

      if (block) {
        const close = code.indexOf(block.close, index + block.open.length);
        return code.slice(index, close === -1 ? code.length : close + block.close.length);
      }

      const line = profile.lineComments.find((open) => code.startsWith(open, index));

      if (!line || (required.has("php") && line === "#" && code[index + 1] === "[")) {
        return;
      }

      if (required.has("attachedMarks") && line === "#" && attachedHash({ code, index })) {
        return;
      }

      const newline = code.indexOf("\n", index);
      return code.slice(index, newline === -1 ? code.length : newline);
    },
  };
}

type StringOpening = { form: SyntaxString; text: string; prefixed: boolean };

function getOpenings(form: SyntaxString): StringOpening[] {
  return [
    { form, prefixed: false, text: form.open },
    ...(form.prefixes ?? []).map((prefix) => ({
      form,
      prefixed: true,
      text: prefix.toLowerCase() + form.open,
    })),
  ];
}

function escapedCharacterLength(code: string, index: number) {
  const point = code.codePointAt(index);
  return point !== undefined && point > MAX_SINGLE_CODE_UNIT ? 2 : 1;
}

function stringEnd({ code, from, form }: { code: string; from: number; form: SyntaxString }) {
  if (form.multiline && !form.escape) {
    const close = code.indexOf(form.close, from);
    return close === -1 ? code.length : close + form.close.length;
  }

  const cursor = { index: from };

  while (cursor.index < code.length) {
    const { index } = cursor;

    if (code.startsWith(form.close, index)) {
      const next = index + form.close.length;

      if (form.escape !== "double" || !code.startsWith(form.close, next)) {
        return next;
      }

      cursor.index = next + form.close.length;
    } else if (form.escape === "backslash" && code[index] === "\\") {
      const next = code[index + 1];

      if (next === undefined || LINE_TERMINATOR.test(next)) {
        return index;
      }

      cursor.index += 1 + escapedCharacterLength(code, index + 1);
    } else if (!form.multiline && code[index] === "\n") {
      return index;
    } else {
      cursor.index += 1;
    }
  }

  return cursor.index;
}

function stringRule(profile: SyntaxProfile, required: ReadonlySet<string>): Rule {
  const openings = profile.strings
    .flatMap(getOpenings)
    .toSorted((a, b) => b.text.length - a.text.length);

  return {
    kind: "string",
    match: ({ code, index }) => {
      if (required.has("markup") && code[index - 1] !== "=") {
        return;
      }

      if (required.has("attachedMarks") && attachedQuote({ code, index })) {
        return;
      }

      if (required.has("singleQuotedChar") && code[index] === "'") {
        return matchSingleQuotedChar({ code, index });
      }

      const opening = openings.find(({ prefixed, text }) =>
        prefixed
          ? code.slice(index, index + text.length).toLowerCase() === text
          : code.startsWith(text, index),
      );

      if (!opening) {
        return;
      }

      const end = stringEnd({ code, form: opening.form, from: index + opening.text.length });
      return code.slice(index, end);
    },
  };
}

function compileProfile(profile: SyntaxProfile): Scanner {
  const required = new Set(profile.requires);

  if (required.has("plain") || profile.requires.some((name) => !KNOWN_REQUIREMENTS.has(name))) {
    return PLAIN;
  }

  const css = required.has("css");
  const markup = required.has("markup");
  const word = required.has("hyphenatedWords") ? HYPHENATED_WORD : WORD;

  const special: Rule[] = [
    ...(required.has("cDirective")
      ? [{ kind: "keyword" as const, match: sticky(/#[ \t]*[a-z]+/uy) }]
      : []),
    ...(required.has("php") ? [{ kind: "keyword" as const, match: sticky(/<\?php|\?>/uy) }] : []),
    ...(markup ? [{ kind: "keyword" as const, match: MARKUP_TAG }] : []),
  ];

  const strings = stringRule(profile, required);

  return {
    builtins: new Set(profile.builtins),
    ignoreCase: profile.ignoreCase,
    keywords: new Set(profile.keywords),
    rules: [
      commentRule(profile, required),
      ...special,
      strings,
      ...(css ? [{ kind: "keyword" as const, match: sticky(/@[\w-]+/uy) }] : []),
      ...(markup ? [] : [{ kind: "number" as const, match: css ? CSS_NUMBER : NUMBER }]),
      { kind: "word", match: css ? CSS_WORD : word },
    ],
  };
}

const SCANNERS = new WeakMap<SyntaxProfile, Scanner>();

export function syntaxScanner(language: string | null): Scanner {
  const profile = findLanguage(language)?.syntax;

  if (!profile) {
    return FALLBACK;
  }

  const cached = SCANNERS.get(profile);

  if (cached) {
    return cached;
  }

  const scanner = compileProfile(profile);
  SCANNERS.set(profile, scanner);
  return scanner;
}
