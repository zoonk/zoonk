import { SUPPLEMENTAL_CODE_LANGUAGES } from "./supplemental-code-languages";
import { C_LIKE, QUOTED, type SyntaxProfile, string, syntax } from "./syntax-profile";

type Language = { aliases: readonly string[]; name: string; syntax: SyntaxProfile };

type Runtime = {
  convention?: string;
  fileName: string;
  runs: "device" | "sandbox";
  timeLimitMs?: number;
};

const PYTHON_PREFIXES = ["b", "f", "r", "bb", "bf", "br", "fb", "ff", "fr", "rb", "rf", "rr"];

const JAVASCRIPT_KEYWORDS =
  "async await break case catch class const continue default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while yield";

const JAVASCRIPT_BUILTINS =
  "Array Boolean Date Error JSON Map Math Number Object Promise Set String console document fetch parseFloat parseInt setInterval setTimeout window";

const CPP_SYNTAX = syntax({
  ...C_LIKE,
  builtins: "NULL cin cout endl free malloc printf puts scanf std strlen",
  keywords:
    "auto bool break case catch char class const continue default delete do double else enum extern false float for if int long namespace new nullptr private protected public return short signed sizeof static struct switch template this throw true try typedef union unsigned using virtual void while",
  requires: ["cDirective"],
});

export const MAX_CODE_BYTES = 65_536;

export function isCodeTooLong(code: string) {
  return new TextEncoder().encode(code).length > MAX_CODE_BYTES;
}

export const PROGRAM_LANGUAGES = {
  ...SUPPLEMENTAL_CODE_LANGUAGES,
  // oxlint-disable-next-line id-length -- C uses its canonical one-letter language ID.
  c: {
    aliases: ["h"],
    convention: "Use int main(void).",
    fileName: "main.c",
    name: "C",
    runs: "sandbox",
    syntax: CPP_SYNTAX,
  },
  cpp: {
    aliases: ["c++", "cc", "cxx", "hpp"],
    convention: "Use int main().",
    fileName: "main.cpp",
    name: "C++",
    runs: "sandbox",
    syntax: CPP_SYNTAX,
  },
  csharp: {
    aliases: ["cs", "c#"],
    convention: "Use top-level statements or a static Main method.",
    fileName: "Program.cs",
    name: "C#",
    runs: "sandbox",
    syntax: syntax({
      ...C_LIKE,
      builtins: "Console Convert DateTime Dictionary Exception List Math String",
      keywords:
        "abstract as async await base bool break byte case catch char class const continue decimal default do double else enum false finally float for foreach if in int interface internal is long namespace new null object out override params private protected public readonly record ref return sealed short static string struct switch this throw true try uint ulong using var virtual void while",
      strings: [
        string('"', { escape: "backslash", prefixes: ["$", "@", "$$", "$@", "@$", "@@"] }),
        QUOTED[1],
      ],
    }),
  },
  css: {
    aliases: ["scss", "less"],
    name: "CSS",
    syntax: syntax({ blockComments: C_LIKE.blockComments, requires: ["css"], strings: QUOTED }),
  },
  go: {
    aliases: ["golang"],
    convention: "Use package main and func main().",
    fileName: "main.go",
    name: "Go",
    runs: "sandbox",
    syntax: syntax({
      ...C_LIKE,
      builtins:
        "append bool byte cap close copy delete error float64 fmt int int64 len make math new panic recover rune sort strconv string strings",
      keywords:
        "break case chan const continue default defer else fallthrough false for func go goto if import interface iota map nil package range return select struct switch true type var",
      strings: [...QUOTED, string("`", { multiline: true })],
    }),
  },
  html: {
    aliases: ["htm", "xml", "svg"],
    convention:
      "Use an HTML fragment without input. Prints the parsed tree in order, two spaces per depth, one opening tag (attributes in double quotes) or double-quoted trimmed text per line. No end tags, comments or blank lines. Scripts never run.",
    fileName: "index.html",
    name: "HTML",
    runs: "device",
    syntax: syntax({
      blockComments: [{ close: "-->", open: "<!--" }],
      requires: ["markup"],
      strings: [string('"'), string("'")],
    }),
  },
  java: {
    aliases: [],
    convention: "Use class Main with public static void main(String[] args).",
    fileName: "Main.java",
    name: "Java",
    runs: "sandbox",
    syntax: syntax({
      ...C_LIKE,
      builtins: "ArrayList HashMap Integer List Map Math Object Scanner String System",
      keywords:
        "abstract boolean break byte case catch char class continue default do double else enum extends false final finally float for if implements import instanceof int interface long new null package private protected public return short static super switch this throw throws true try var void while",
    }),
  },
  javascript: {
    aliases: ["js", "jsx", "mjs", "cjs", "node"],
    convention:
      "It runs on its own, with no web page (no document, window or DOM), and console.log prints like Node on one line (arrays as [ 1, 2 ], objects as { a: 1 }).",
    fileName: "main.js",
    name: "JavaScript",
    runs: "device",
    syntax: syntax({
      ...C_LIKE,
      builtins: JAVASCRIPT_BUILTINS,
      keywords: JAVASCRIPT_KEYWORDS,
      strings: [...QUOTED, string("`", { escape: "backslash", multiline: true })],
    }),
    timeLimitMs: 3000,
  },
  kotlin: {
    aliases: ["kt", "kts"],
    convention: "Use fun main() with no package declaration.",
    fileName: "Main.kt",
    name: "Kotlin",
    runs: "sandbox",
    syntax: syntax({
      ...C_LIKE,
      builtins:
        "Any Array Boolean Char Double Int List Long Map MutableList Set String Unit arrayOf listOf mapOf mutableListOf print println setOf",
      keywords:
        "as break class companion continue data do else enum false for fun if import in interface internal is null object open override package private protected public return sealed super this throw true try val var when while",
      strings: [string('"""', { multiline: true }), ...QUOTED],
    }),
  },
  php: {
    aliases: [],
    convention: "Start with <?php.",
    fileName: "main.php",
    name: "PHP",
    runs: "sandbox",
    syntax: syntax({
      ...C_LIKE,
      builtins:
        "array_filter array_map count explode implode in_array json_encode printf sprintf str_repeat strlen strtolower strtoupper var_dump",
      keywords:
        "abstract and array as break case catch class const continue default do echo else elseif empty extends false final finally fn for foreach function global if implements instanceof interface isset match namespace new null or print private protected public readonly require return static switch throw trait true try unset use while yield",
      lineComments: ["//", "#"],
      requires: ["php"],
    }),
  },
  python: {
    aliases: ["py", "python3", "py3"],
    convention: "Use Python's standard library.",
    fileName: "main.py",
    name: "Python",
    runs: "device",
    syntax: syntax({
      builtins:
        "abs bool dict enumerate float input int len list map max min open print range reversed round self set sorted str sum tuple type zip",
      keywords:
        "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield",
      lineComments: ["#"],
      strings: [
        string('"""', { multiline: true, prefixes: PYTHON_PREFIXES }),
        string("'''", { multiline: true, prefixes: PYTHON_PREFIXES }),
        string('"', { escape: "backslash", prefixes: PYTHON_PREFIXES }),
        string("'", { escape: "backslash", prefixes: PYTHON_PREFIXES }),
      ],
    }),
    timeLimitMs: 5000,
  },
  ruby: {
    aliases: ["rb"],
    fileName: "main.rb",
    name: "Ruby",
    runs: "sandbox",
    syntax: syntax({
      builtins:
        "Array Float Hash Integer String attr_accessor attr_reader lambda p print proc puts raise require",
      keywords:
        "alias and begin break case class def do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield",
      lineComments: ["#"],
      strings: QUOTED,
    }),
  },
  rust: {
    aliases: ["rs"],
    convention: "Use fn main().",
    fileName: "main.rs",
    name: "Rust",
    runs: "sandbox",
    syntax: syntax({
      ...C_LIKE,
      builtins:
        "Box Err HashMap None Ok Option Result Some String Vec bool char eprintln f32 f64 format i32 i64 isize panic print println str u32 u64 u8 usize vec",
      keywords:
        "as break const continue crate dyn else enum false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while",
      requires: ["singleQuotedChar"],
    }),
  },
  sql: {
    aliases: ["postgres", "postgresql", "mysql", "sqlite", "mariadb"],
    name: "SQL",
    syntax: syntax({
      blockComments: C_LIKE.blockComments,
      builtins:
        "abs acos acosh asin asinh atan atan2 atanh avg ceil ceiling coalesce cos cosh count degrees exp floor length ln log log10 log2 lower max min mod now pi pow power radians round sign sin sinh sqrt substr sum tan tanh trunc upper",
      ignoreCase: true,
      keywords:
        "all alter and as asc between by case create cross delete desc distinct drop else end exists false foreign from full group having in index inner insert into is join key left like limit not null offset on or order outer primary references right select set table then true union update values view when where with",
      lineComments: ["--"],
      strings: [string("'", { escape: "double", multiline: true })],
    }),
  },
  swift: {
    aliases: [],
    fileName: "main.swift",
    name: "Swift",
    runs: "sandbox",
    syntax: syntax({
      ...C_LIKE,
      builtins: "Array Bool Character Dictionary Double Float Int Set String abs max min print",
      keywords:
        "as break case catch class continue default defer do else enum extension false for func guard if import in init inout internal is let nil private protocol public repeat return self Self static struct switch throw throws true try var where while",
      strings: [string('"""', { multiline: true }), QUOTED[0]],
    }),
  },
  text: {
    aliases: ["txt", "plaintext", "plain", "output", "console", "log"],
    name: "Plain text",
    syntax: syntax({ requires: ["plain"] }),
  },
  typescript: {
    aliases: ["ts", "tsx", "mts", "cts"],
    convention: "Use top-level TypeScript and console.log, with no imports.",
    fileName: "main.ts",
    name: "TypeScript",
    runs: "sandbox",
    syntax: syntax({
      ...C_LIKE,
      builtins: `${JAVASCRIPT_BUILTINS} Partial Readonly Record any boolean never number object string unknown`,
      keywords: `${JAVASCRIPT_KEYWORDS} abstract as declare enum implements interface keyof namespace private protected public readonly satisfies type`,
      strings: [...QUOTED, string("`", { escape: "backslash", multiline: true })],
    }),
  },
} as const satisfies Record<string, Language | (Language & Runtime)>;

const REGISTRY: Readonly<Partial<Record<string, Language & Partial<Runtime>>>> = PROGRAM_LANGUAGES;

type LanguageId = keyof typeof PROGRAM_LANGUAGES;
export type ProgramLanguage = {
  [Id in LanguageId]: (typeof PROGRAM_LANGUAGES)[Id] extends Runtime ? Id : never;
}[LanguageId];
export type SandboxLanguage = {
  [Id in ProgramLanguage]: (typeof PROGRAM_LANGUAGES)[Id]["runs"] extends "sandbox" ? Id : never;
}[ProgramLanguage];

export function isSandboxLanguage(language: string): language is SandboxLanguage {
  return Object.hasOwn(REGISTRY, language) && REGISTRY[language]?.runs === "sandbox";
}

function isProgramLanguage(language: LanguageId): language is ProgramLanguage {
  return "runs" in PROGRAM_LANGUAGES[language];
}

const LANGUAGE_IDS = Object.keys(PROGRAM_LANGUAGES)
  .toSorted()
  .filter((id): id is LanguageId => Object.hasOwn(PROGRAM_LANGUAGES, id));
export const PROGRAM_LANGUAGE_IDS = LANGUAGE_IDS.filter((id) => isProgramLanguage(id));
export const SANDBOX_LANGUAGE_IDS = PROGRAM_LANGUAGE_IDS.filter((id) => isSandboxLanguage(id));

const BY_NAME = new Map<string, Language & Partial<Runtime>>(
  LANGUAGE_IDS.flatMap((id) =>
    [id, ...PROGRAM_LANGUAGES[id].aliases].map((alias) => [alias, PROGRAM_LANGUAGES[id]] as const),
  ),
);

export function findLanguage(name: string | null): (Language & Partial<Runtime>) | undefined {
  return BY_NAME.get(name?.toLowerCase() ?? "");
}

export function describeCodeLanguage(language: string) {
  const entry = findLanguage(language);

  return entry?.fileName
    ? { fileName: entry.fileName, name: entry.name, runsOnDevice: entry.runs === "device" }
    : null;
}

export function codeLanguageCatalog() {
  return {
    languages: LANGUAGE_IDS.map((id) => {
      const { aliases, name, syntax: profile } = PROGRAM_LANGUAGES[id];
      return { aliases, id, name, syntax: profile };
    }),
  };
}
