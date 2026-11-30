import { C_LIKE, QUOTED, string, syntax } from "./syntax-profile";

export const SUPPLEMENTAL_CODE_LANGUAGES = {
  "asm-x86-64-nasm": {
    aliases: ["asm", "nasm", "assembly"],
    convention: "Use x86-64 NASM syntax on Linux with a global _start label and Linux syscalls.",
    fileName: "main.asm",
    name: "x86-64 NASM Assembly",
    runs: "sandbox",
    syntax: syntax({
      builtins: "rax rbx rcx rdx rsi rdi rsp rbp eax edi",
      ignoreCase: true,
      keywords:
        "section global extern bits default equ db dw dd dq resb resw mov lea push pop add sub xor cmp test jmp je jne call ret syscall",
      lineComments: [";"],
      strings: QUOTED,
    }),
  },
  bash: {
    aliases: ["sh", "shell", "shell-script", "zsh"],
    fileName: "main.sh",
    name: "Bash",
    runs: "sandbox",
    syntax: syntax({
      builtins: "cd echo printf read set source test unset",
      keywords:
        "if then else elif fi for in do done while until case esac function local export readonly return break continue",
      lineComments: ["#"],
      requires: ["attachedMarks"],
      strings: [QUOTED[0], string("'"), string("`", { escape: "backslash", multiline: true })],
    }),
  },
  cobol: {
    aliases: ["cob", "cbl"],
    convention: "Use GnuCOBOL free-format source and a PROGRAM-ID other than main.",
    fileName: "main.cob",
    name: "COBOL",
    runs: "sandbox",
    syntax: syntax({
      builtins: "run",
      ignoreCase: true,
      keywords:
        "accept add call compute data display division else end-if evaluate goback identification if move perform pic procedure program-id section stop subtract working-storage",
      lineComments: ["*>"],
      requires: ["hyphenatedWords"],
      strings: QUOTED,
    }),
  },
  "common-lisp": {
    aliases: ["lisp", "cl", "sbcl"],
    convention: "Use SBCL Common Lisp.",
    fileName: "main.lisp",
    name: "Common Lisp",
    runs: "sandbox",
    syntax: syntax({
      blockComments: [{ close: "|#", open: "#|" }],
      builtins: "car cdr cons format list mapcar print reduce",
      ignoreCase: true,
      keywords:
        "defconstant defmacro defparameter defun defvar do dolist dotimes if lambda let loop nil progn quote setf t unless when",
      lineComments: [";"],
      requires: ["hyphenatedWords"],
      strings: [QUOTED[0]],
    }),
  },
  dart: {
    aliases: [],
    convention: "Use void main().",
    fileName: "main.dart",
    name: "Dart",
    runs: "sandbox",
    syntax: syntax({
      ...C_LIKE,
      builtins: "Future Iterable List Map Object Set String bool double int print",
      keywords:
        "abstract as assert async await break case catch class const continue default do else enum extends false final for if implements import in is late new null return static super switch this throw true try var void while yield",
      strings: [string('"""', { multiline: true }), string("'''", { multiline: true }), ...QUOTED],
    }),
  },
  elixir: {
    aliases: ["ex", "exs"],
    fileName: "main.exs",
    name: "Elixir",
    runs: "sandbox",
    syntax: syntax({
      builtins: "Enum IO Kernel List Map String",
      keywords:
        "after alias and case cond def defmodule defp do else end false fn for if import in nil not or receive require rescue true unless use when with",
      lineComments: ["#"],
      strings: QUOTED,
    }),
  },
  erlang: {
    aliases: ["erl", "hrl"],
    convention: "Start with #!/usr/bin/env escript and define main(_Args).",
    fileName: "main.erl",
    name: "Erlang",
    runs: "sandbox",
    syntax: syntax({
      builtins: "atom_to_list erlang false io length lists self true",
      keywords:
        "after and andalso begin case catch div end fun if not of or orelse receive rem try when xor",
      lineComments: ["%"],
      strings: QUOTED,
    }),
  },
  fortran: {
    aliases: ["f", "f90", "f95", "f03", "f08"],
    convention: "Use free-form Fortran.",
    fileName: "main.f90",
    name: "Fortran",
    runs: "sandbox",
    syntax: syntax({
      builtins: "abs int max min mod real sqrt sum",
      ignoreCase: true,
      keywords:
        "allocate call character contains cycle deallocate do else elseif end exit function if implicit integer logical module none print program real return select stop subroutine then use write",
      lineComments: ["!"],
      strings: [string("'", { escape: "double" }), string('"', { escape: "double" })],
    }),
  },
  fsharp: {
    aliases: ["fs", "fsx", "f#"],
    convention: "Use top-level statements or an [<EntryPoint>] function.",
    fileName: "Program.fs",
    name: "F#",
    runs: "sandbox",
    syntax: syntax({
      ...C_LIKE,
      blockComments: [{ close: "*)", open: "(*" }],
      builtins: "Array List Option Seq Some None printf printfn",
      keywords:
        "and as assert do else false for fun function if in let match module mutable namespace new of open rec return then true try type use when while with yield",
      requires: ["singleQuotedChar"],
    }),
  },
  haskell: {
    aliases: ["hs"],
    convention: "Define main as an IO action.",
    fileName: "Main.hs",
    name: "Haskell",
    runs: "sandbox",
    syntax: syntax({
      blockComments: [{ close: "-}", open: "{-" }],
      builtins: "Either IO Int Just Left Maybe Nothing Right String map print putStrLn return",
      keywords:
        "case class data deriving do else if import in instance let module newtype of then type where",
      lineComments: ["--"],
      requires: ["singleQuotedChar"],
      strings: QUOTED,
    }),
  },
  julia: {
    aliases: ["jl"],
    fileName: "main.jl",
    name: "Julia",
    runs: "sandbox",
    syntax: syntax({
      blockComments: [{ close: "=#", open: "#=" }],
      builtins: "Float64 Int String Vector length map print println",
      keywords:
        "begin break catch const continue do else elseif end export false finally for function global if import let local macro module mutable quote return struct true try using while",
      lineComments: ["#"],
      requires: ["attachedMarks"],
      strings: [string('"""', { multiline: true }), ...QUOTED],
    }),
  },
  lua: {
    aliases: [],
    fileName: "main.lua",
    name: "Lua",
    runs: "sandbox",
    syntax: syntax({
      blockComments: [{ close: "]]", open: "--[[" }],
      builtins: "assert ipairs math pairs print require string table tonumber tostring type",
      keywords:
        "and break do else elseif end false for function goto if in local nil not or repeat return then true until while",
      lineComments: ["--"],
      strings: [{ close: "]]", multiline: true, open: "[[" }, ...QUOTED],
    }),
  },
  ocaml: {
    aliases: ["ml", "mli"],
    fileName: "main.ml",
    name: "OCaml",
    runs: "sandbox",
    syntax: syntax({
      blockComments: [{ close: "*)", open: "(*" }],
      builtins: "Array List None Option Some String print_endline",
      keywords:
        "and as assert begin class do done else end exception false for fun function if in include let match module mutable of open rec then true try type when while with",
      requires: ["singleQuotedChar"],
      strings: QUOTED,
    }),
  },
  octave: {
    aliases: ["gnu-octave"],
    convention: "Use a script and print explicitly with disp or printf.",
    fileName: "main.m",
    name: "Octave",
    runs: "sandbox",
    syntax: syntax({
      blockComments: [
        { close: "%}", open: "%{" },
        { close: "#}", open: "#{" },
      ],
      builtins: "disp fprintf length linspace mean ones plot size sum zeros",
      keywords:
        "break case catch continue do else elseif end endfor endfunction endif for function global if otherwise persistent return switch try until while",
      lineComments: ["%", "#"],
      requires: ["attachedMarks"],
      strings: QUOTED,
    }),
  },
  pascal: {
    aliases: ["pas", "delphi", "objectpascal"],
    convention: "Use Free Pascal syntax.",
    fileName: "main.pas",
    name: "Pascal",
    runs: "sandbox",
    syntax: syntax({
      blockComments: [
        { close: "}", open: "{" },
        { close: "*)", open: "(*" },
      ],
      builtins: "boolean char integer readln string write writeln",
      ignoreCase: true,
      keywords:
        "and array begin case const div do downto else end for function if mod nil not of or procedure program record repeat then to type until uses var while with",
      lineComments: ["//"],
      strings: [string("'", { escape: "double" })],
    }),
  },
  perl: {
    aliases: ["pl", "pm"],
    fileName: "main.pl",
    name: "Perl",
    runs: "sandbox",
    syntax: syntax({
      builtins: "chomp defined join length map print say scalar split",
      keywords:
        "continue do else elsif for foreach given if last local my next no our package redo require return state sub unless until use when while",
      lineComments: ["#"],
      requires: ["attachedMarks"],
      strings: QUOTED,
    }),
  },
  prolog: {
    aliases: ["swi-prolog"],
    convention: "Define main/0 in SWI-Prolog.",
    fileName: "main.pl",
    name: "Prolog",
    runs: "sandbox",
    syntax: syntax({
      blockComments: C_LIKE.blockComments,
      builtins: "append findall format length member nl write writeln",
      keywords: "is mod div not true fail",
      lineComments: ["%"],
      strings: QUOTED,
    }),
  },
  // oxlint-disable-next-line id-length -- R uses its canonical one-letter language ID.
  r: {
    aliases: ["rscript"],
    convention: "Print explicitly with print or cat.",
    fileName: "main.R",
    name: "R",
    runs: "sandbox",
    syntax: syntax({
      builtins: "c length list mean print seq sum vector",
      keywords: "break else FALSE for function if in Inf NA NaN next NULL repeat TRUE while",
      lineComments: ["#"],
      strings: QUOTED,
    }),
  },
  scala: {
    aliases: ["sc"],
    convention: "Use Scala 3 syntax and define main(args: Array[String]) in object Main.",
    fileName: "Main.scala",
    name: "Scala",
    runs: "sandbox",
    syntax: syntax({
      ...C_LIKE,
      builtins: "Array Int List Map None Option Some String println",
      keywords:
        "abstract case class def else enum extends false final for given if import lazy match new null object override package private return sealed then trait true try type val var while with yield",
      strings: [string('"""', { multiline: true }), ...QUOTED],
    }),
  },
} as const;
