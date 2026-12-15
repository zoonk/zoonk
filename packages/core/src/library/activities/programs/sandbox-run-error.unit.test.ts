import { describe, expect, it } from "vitest";
import { sandboxRunError } from "./execute-sandbox-program";

describe(sandboxRunError, () => {
  it("reports the original TypeScript throw after the compiler erases an interface", () => {
    const diagnostics =
      'main.ts:8\n  throw new Error("empty cart");\n  ^\n\nError: empty cart\n    at Object.<anonymous> (main.ts:8:9)';

    expect(sandboxRunError("typescript", diagnostics)).toStrictEqual({
      line: 8,
      message: "Error: empty cart",
    });
  });

  it.each([
    [
      "cpp",
      "terminate called after throwing an instance of 'std::runtime_error'\n  what():  empty cart",
      "empty cart",
    ],
    [
      "pascal",
      "An unhandled exception occurred at $00000001001CC77C:\nException: empty cart\n  $00000001001CC77C",
      "Exception: empty cart",
    ],
  ] as const)(
    "keeps the %s exception message when the runtime gives no location",
    (language, diagnostics, message) => {
      expect(sandboxRunError(language, diagnostics)).toStrictEqual({ line: null, message });
    },
  );

  it.each([
    [
      "lua",
      "lua5.4: main.lua:3: empty cart\nstack traceback:\n\t[C]: in function 'error'\n\tmain.lua:3: in main chunk",
      "empty cart",
    ],
    [
      "java",
      'Exception in thread "main" java.lang.IllegalStateException: empty cart\n\tat Main.reportError(Main.java:3)\n\tat Main.main(Main.java:5)',
      'Exception in thread "main" java.lang.IllegalStateException: empty cart',
    ],
    ["ruby", "main.rb:3:in '<main>': empty cart (RuntimeError)", "empty cart (RuntimeError)"],
    [
      "bash",
      'main.sh: line 3: 1/0: division by 0 (error token is "0")',
      '1/0: division by 0 (error token is "0")',
    ],
    [
      "erlang",
      "escript: exception error: empty_cart\n  in function main_erl:main/1 (main.erl:3)",
      "escript: exception error: empty_cart",
    ],
    [
      "go",
      "panic: empty cart\n\ngoroutine 1 [running]:\nmain.main()\n\t/tmp/main.go:3 +0x2c",
      "panic: empty cart",
    ],
    [
      "rust",
      "thread 'main' (372003180) panicked at main.rs:3:5:\nempty cart\nnote: run with `RUST_BACKTRACE=1` environment variable to display a backtrace",
      "empty cart",
    ],
    [
      "kotlin",
      'Exception in thread "main" java.lang.IllegalStateException: empty cart\n\tat MainKt.main(Main.kt:3)\n\tat MainKt.main(Main.kt)',
      'Exception in thread "main" java.lang.IllegalStateException: empty cart',
    ],
    [
      "scala",
      'Exception in thread "main" java.lang.IllegalStateException: empty cart\n\tat Main$.main(Main.scala:3)\n\tat Main.main(Main.scala)',
      'Exception in thread "main" java.lang.IllegalStateException: empty cart',
    ],
    [
      "csharp",
      "Unhandled exception. System.InvalidOperationException: empty cart\n   at Program.<Main>$(String[] args) in /tmp/Program.cs:line 3",
      "Unhandled exception. System.InvalidOperationException: empty cart",
    ],
    [
      "fsharp",
      "Unhandled exception. System.Exception: empty cart\n   at <StartupCode$main>.$Program.main@() in /tmp/Program.fs:line 3",
      "Unhandled exception. System.Exception: empty cart",
    ],
    [
      "dart",
      "Unhandled exception:\nBad state: empty cart\n#0      main (file:///tmp/main.dart:3:3)",
      "Bad state: empty cart",
    ],
    [
      "haskell",
      "main: empty cart\nCallStack (from HasCallStack):\n  error, called at Main.hs:3:8 in main:Main",
      "empty cart",
    ],
    [
      "typescript",
      'main.ts:3\nthrow "empty cart"\n^\nempty cart\n(Use `node --trace-uncaught ...` to show where the exception was thrown)',
      "empty cart",
    ],
    [
      "asm-x86-64-nasm",
      "main.asm:3: error: symbol `missing' not defined",
      "symbol `missing' not defined",
    ],
    [
      "bash",
      "main.sh: line 3: syntax error near unexpected token `)'\nmain.sh: line 3: `)'",
      "syntax error near unexpected token `)'",
    ],
    [
      "c",
      "main.c: In function ‘main’:\nmain.c:3:10: error: ‘missing’ undeclared (first use in this function)\n    3 |   return missing;\n      |          ^~~~~~~\nmain.c:3:10: note: each undeclared identifier is reported only once for each function it appears in",
      "‘missing’ undeclared (first use in this function)",
    ],
    [
      "cobol",
      "main.cob:3: error: syntax error, unexpected Identifier, expecting DIVISION\n    1 | identification division.\n    2 | program-id. hello-world.\n    3 > procedure divison.\n    4 | <EOF>",
      "syntax error, unexpected Identifier, expecting DIVISION",
    ],
    [
      "common-lisp",
      'Unhandled SB-C::INPUT-ERROR-IN-LOAD in thread #<SB-THREAD:THREAD tid=688 "main thread" RUNNING\n                                                 {1200C00003}>:\n  READ error during LOAD:\n\n    unmatched close parenthesis\n\n      Line: 3, Column: 1, File-Position: 2\n\n      Stream: #<SB-SYS:FD-STREAM for "file /var/tmp/zoonk-code/ae6d298e-0583-4938-9d48-23520e6a11fd/main.lisp" {1200BE07F3}>',
      "unmatched close parenthesis",
    ],
    [
      "cpp",
      "main.cpp: In function ‘int main()’:\nmain.cpp:3:14: error: ‘missing’ was not declared in this scope\n    3 | int main() { missing; }\n      |              ^~~~~~~",
      "‘missing’ was not declared in this scope",
    ],
    [
      "csharp",
      "Program.cs(3,1): error CS0103: The name 'Missing' does not exist in the current context",
      "The name 'Missing' does not exist in the current context",
    ],
    [
      "dart",
      "main.dart:3:3: Error: Method not found: 'missing'.\n  missing();\n  ^^^^^^^",
      "Method not found: 'missing'.",
    ],
    [
      "elixir",
      "** (SyntaxError) invalid syntax found on main.exs:3:1:\n    error: unexpected token: )\n    │\n  3 │ )\n    │ ^\n    │\n    └─ main.exs:3:1\n    (elixir 1.18.3) lib/code.ex:1525: Code.require_file/2",
      "unexpected token: )",
    ],
    [
      "erlang",
      "main.erl:3:5: syntax error before: ')'\nescript: There were compilation errors.",
      "syntax error before: ')'",
    ],
    [
      "fortran",
      "main.f90:3:18:\n\n    3 |   print *, missing\n      |                  1\nError: Symbol ‘missing’ at (1) has no IMPLICIT type",
      "Symbol ‘missing’ at (1) has no IMPLICIT type",
    ],
    [
      "fsharp",
      "/var/tmp/zoonk-code/31c2d83c-803e-4cf6-ad41-a5a977b8e749/Program.fs(3,14): error FS0039: The value or constructor 'missing' is not defined.",
      "The value or constructor 'missing' is not defined.",
    ],
    [
      "fsharp",
      "/var/tmp/zoonk-code/31c2d83c-803e-4cf6-ad41-a5a977b8e749/Program.fs(3,14): error FS0039: The value or constructor 'totla' is not defined. Maybe you want one of the following:\u001D   total",
      "The value or constructor 'totla' is not defined. Maybe you want one of the following: total",
    ],
    ["go", "# command-line-arguments\n./main.go:3:15: undefined: missing", "undefined: missing"],
    [
      "haskell",
      "[1 of 2] Compiling Main             ( Main.hs, Main.o )\nMain.hs:3:8: error: [GHC-88464] Variable not in scope: missing\n  |\n3 | main = missing\n  |        ^^^^^^^",
      "Variable not in scope: missing",
    ],
    [
      "java",
      "Main.java:3: error: cannot find symbol\nclass Main { public static void main(String[] args) { missing(); } }\n                                                      ^\n  symbol:   method missing()\n  location: class Main\n1 error",
      "cannot find symbol",
    ],
    [
      "julia",
      "ERROR: LoadError: ParseError:\n# Error @ /var/tmp/zoonk-code/ead429e3-4077-4ed8-ab87-84242e47c3cd/main.jl:3:5\n\nx = )\n#   ╙ ── unexpected `)`",
      "unexpected `)`",
    ],
    [
      "kotlin",
      "Main.kt:3:14: error: unresolved reference 'missing'.\nfun main() { missing() }\n             ^^^^^^^",
      "unresolved reference 'missing'.",
    ],
    ["lua", "lua5.4: main.lua:3: unexpected symbol near ')'", "unexpected symbol near ')'"],
    [
      "ocaml",
      'File "main.ml", line 3, characters 9-16:\n3 | let () = missing ()\n             ^^^^^^^\nError: Unbound value missing\nHint:   Did you mean min_int?',
      "Unbound value missing",
    ],
    [
      "octave",
      "error: syntax error near line 3, column 13 in file /var/tmp/zoonk-code/02cfb501-806c-49e9-8a0b-2400da9c9c17/main.m",
      "syntax error",
    ],
    [
      "pascal",
      'Free Pascal Compiler version 3.2.2+dfsg-49 [2026/02/27] for x86_64\nCopyright (c) 1993-2021 by Florian Klaempfl and others\nTarget OS: Linux for x86-64\nCompiling main.pas\nmain.pas(3,3) Error: Identifier not found "missing"\nmain.pas(4,4) Fatal: There were 1 errors compiling module, stopping\nFatal: Compilation aborted\nError: /usr/bin/ppcx64 returned an error exitcode',
      'Identifier not found "missing"',
    ],
    [
      "perl",
      'syntax error at main.pl line 3, near ")"\nExecution of main.pl aborted due to compilation errors.',
      'syntax error, near ")"',
    ],
    [
      "php",
      'Parse error: syntax error, unexpected token ";" in /var/tmp/zoonk-code/9d943c18-958e-4af9-8e6b-91f3a995dc0c/main.php on line 3',
      'syntax error, unexpected token ";"',
    ],
    [
      "prolog",
      "ERROR: /var/tmp/zoonk-code/2645bf55-76ec-48bf-93b1-b77e6eb1f898/main.pl:3:8: Syntax error: Illegal start of term",
      "Syntax error: Illegal start of term",
    ],
    [
      "r",
      "Error in source(\"main.R\") : main.R:3:1: unexpected ')'\n2: \n3: )\n   ^\nExecution halted",
      "unexpected ')'",
    ],
    [
      "ruby",
      "main.rb: --> main.rb\nUnmatched `)', missing `(' ?\n> 3  )\nmain.rb:3: syntax error, unexpected ')' (SyntaxError)",
      "syntax error, unexpected ')' (SyntaxError)",
    ],
    [
      "rust",
      "error[E0425]: cannot find function `missing` in this scope\n --> main.rs:3:13\n  |\n3 | fn main() { missing(); }\n  |             ^^^^^^^ not found in this scope\n\nerror: aborting due to 1 previous error",
      "cannot find function `missing` in this scope",
    ],
    [
      "scala",
      '-- [E007] Type Mismatch Error: Main.scala:3:17 ---------------------------------\n3 |    val n: Int = "text"\n  |                 ^^^^^^\n  |                 Found:    ("text" : String)\n  |                 Required: Int\n  |\n  | longer explanation available when compiling with `-explain`\n1 error found',
      'Found: ("text" : String), Required: Int',
    ],
    [
      "swift",
      "main.swift:3:1: error: cannot find 'missing' in scope\n1 | \n2 | \n3 | missing()\n  | `- error: cannot find 'missing' in scope",
      "cannot find 'missing' in scope",
    ],
    [
      "typescript",
      "main.ts(3,7): error TS2322: Type 'string' is not assignable to type 'number'.",
      "Type 'string' is not assignable to type 'number'.",
    ],
    [
      "haskell",
      "Main.hs:3:8: error: [GHC-88464]\n    Variable not in scope: missing",
      "Variable not in scope: missing",
    ],
    [
      "octave",
      "error: parse error near line 3 of file /var/tmp/zoonk-code/02cfb501-806c-49e9-8a0b-2400da9c9c17/main.m\n\n  syntax error",
      "syntax error",
    ],
    ["perl", "Illegal division by zero at main.pl line 3.", "Illegal division by zero"],
    [
      "elixir",
      "** (RuntimeError) bad input\n    main.exs:3: (file)\n    (elixir 1.18.3) lib/code.ex:1525: Code.require_file/2",
      "bad input",
    ],
    [
      "julia",
      "ERROR: LoadError: UndefVarError: `missing_name` not defined in `Main`\nSuggestion: check for spelling errors or missing imports.\nStacktrace:\n [1] top-level scope\n   @ /var/tmp/zoonk-code/ab8e1bee-395b-44c2-9bd7-e00dffe1890b/main.jl:3\n [2] include(mod::Module, _path::String)\n   @ Base ./Base.jl:309\n [3] exec_options(opts::Base.JLOptions)\n   @ Base ./client.jl:344\n [4] _start()\n   @ Base ./client.jl:577\nin expression starting at /var/tmp/zoonk-code/ab8e1bee-395b-44c2-9bd7-e00dffe1890b/main.jl:3",
      "UndefVarError: `missing_name` not defined in `Main`",
    ],
    [
      "octave",
      "error: 'missing' undefined near line 3, column 1\n\nThe 'missing' function belongs to the 'datatypes' package indexed in\nOctave Packages at <https://packages.octave.org> which seems not to be\ninstalled on your system.\nerror: called from\n    main at line 3 column 1",
      "'missing' undefined",
    ],
    [
      "php",
      "Fatal error: Uncaught DivisionByZeroError: Division by zero in /var/tmp/zoonk-code/43bb3f5c-f08d-48d6-ba9c-adaabfd8861a/main.php:3\nStack trace:\n#0 {main}\n  thrown in /var/tmp/zoonk-code/43bb3f5c-f08d-48d6-ba9c-adaabfd8861a/main.php on line 3",
      "Division by zero",
    ],
  ] as const)(
    "extracts the source line and message from %s diagnostics",
    (language, diagnostics, message) => {
      expect(sandboxRunError(language, diagnostics)).toStrictEqual({ line: 3, message });
    },
  );
});
