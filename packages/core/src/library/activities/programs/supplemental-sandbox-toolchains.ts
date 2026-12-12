import "server-only";
import {
  type SandboxToolchain,
  apt,
  defaultResources,
  dotnetDefines,
  dotnetFiles,
  dotnetInstall,
  dotnetReferences,
  dotnetRun,
  dotnetSdk,
  nativeRun,
} from "./sandbox-toolchain";
import { PINNED_SANDBOX_TOOLCHAINS } from "./sandbox-toolchain-versions";

const { version: juliaVersion } = PINNED_SANDBOX_TOOLCHAINS.julia;
const { version: scalaVersion } = PINNED_SANDBOX_TOOLCHAINS.scala;
const juliaSeries = juliaVersion.split(".").slice(0, 2).join(".");
const scalaArchive = `https://github.com/scala/scala3/releases/download/${scalaVersion}/scala3-${scalaVersion}.tar.gz`;
const scalaJava = ["java", "-XX:TieredStopAtLevel=1", "-cp"];
const scalaLibrary = `/opt/scala/maven2/org/scala-lang/scala-library/${scalaVersion}/scala-library-${scalaVersion}.jar`;

export const SUPPLEMENTAL_SANDBOX_TOOLCHAINS = {
  "asm-x86-64-nasm": {
    ...defaultResources,
    compile: ["sh", "-ec", "nasm -f elf64 main.asm -o main.o && ld -o main main.o"],
    errorLine: /main\.asm:(?<line>\d+):/u,
    install: `test "$(uname -m)" = x86_64 && ${apt("nasm binutils")}`,
    run: nativeRun,
    smoke: {
      hello:
        "section .rodata\nmsg: db 'hello', 10\nsection .text\nglobal _start\n_start:\n  mov eax, 1\n  mov edi, 1\n  lea rsi, [rel msg]\n  mov edx, 6\n  syscall\n  mov eax, 60\n  xor edi, edi\n  syscall",
      invalid: "section .text\n_start:\n  mov eax, missing",
      message: "symbol `missing' not defined",
    },
  },
  bash: {
    ...defaultResources,
    errorLine: /main\.sh: line (?<line>\d+):/u,
    errorMessage: /^main\.sh: line \d+: (?<message>[^\n]+)/mu,
    install: apt("bash"),
    run: ["bash", "--noprofile", "--norc", "main.sh"],
    smoke: {
      hello: String.raw`printf 'hello\n'`,
      invalid: "\n\n)",
      message: "syntax error near unexpected token `)'",
    },
  },
  // oxlint-disable-next-line id-length -- C uses its canonical one-letter language ID.
  c: {
    ...defaultResources,
    compile: ["gcc", "-std=c23", "-o", "main", "main.c"],
    errorLine: /main\.c:(?<line>\d+):/u,
    install: apt("gcc libc6-dev"),
    run: nativeRun,
    smoke: {
      hello: '#include <stdio.h>\nint main(void) { puts("hello"); }',
      invalid: "int main(void) {\n\n  return missing;\n}",
      message: "‘missing’ undeclared (first use in this function)",
    },
  },
  cobol: {
    ...defaultResources,
    compile: ["cobc", "-A", "-w", "-free", "-x", "-o", "main", "main.cob"],
    errorLine: /main\.cob:(?<line>\d+):/u,
    install: apt("gnucobol libc6-dev"),
    run: nativeRun,
    smoke: {
      hello:
        'identification division.\nprogram-id. hello-world.\nprocedure division.\n    display "hello"\n    stop run.\n',
      invalid: "identification division.\nprogram-id. hello-world.\nprocedure divison.\n",
      message: "syntax error, unexpected Identifier, expecting DIVISION",
    },
  },
  "common-lisp": {
    ...defaultResources,
    errorLine: /Line: (?<line>\d+), Column:/u,
    errorMessage: /READ error during LOAD:\s*(?<message>[^\n]+)/u,
    install: apt("sbcl"),
    run: ["sbcl", "--script", "main.lisp"],
    smoke: {
      hello: '(format t "hello~%")',
      invalid: "\n\n)",
      message: "unmatched close parenthesis",
    },
  },
  dart: {
    ...defaultResources,
    errorLine: /main\.dart:(?<line>\d+):/u,
    errorMessage: /^Unhandled exception:\n(?<message>[^\n]+)/mu,
    install: `${apt("unzip")} && curl -fsSL https://storage.googleapis.com/dart-archive/channels/stable/release/${PINNED_SANDBOX_TOOLCHAINS.dart.version}/sdk/dartsdk-linux-x64-release.zip -o dart.zip && echo '648ebde962aab334099dcb5f9bbbce7c58e7b89a343ae8b28290c9723bfabe02  dart.zip' | sha256sum -c - && unzip -q -o dart.zip -d /opt && rm dart.zip`,
    run: ["/opt/dart-sdk/bin/dart", "--disable-dart-dev", "main.dart"],
    smoke: {
      hello: 'void main() { print("hello"); }',
      invalid: "void main() {\n\n  missing();\n}",
      message: "Method not found: 'missing'.",
    },
    startSeconds: 2,
  },
  elixir: {
    ...defaultResources,
    errorLine: /main\.exs:(?<line>\d+):/u,
    errorMessage: /^\*\* \([^)]+\) (?:[^\n]+:\n[ \t]*error:[ \t]*)?(?<message>[^\n]+)/mu,
    install: apt("elixir"),
    run: ["elixir", "main.exs"],
    smoke: { hello: 'IO.puts("hello")', invalid: "\n\n)", message: "unexpected token: )" },
    startSeconds: 2,
  },
  erlang: {
    ...defaultResources,
    errorLine: /main\.erl:(?<line>\d+)/u,
    install: apt("erlang-base"),
    run: ["escript", "main.erl"],
    smoke: {
      hello: '#!/usr/bin/env escript\nmain(_) -> io:format("hello~n").',
      invalid: "#!/usr/bin/env escript\nmain(_) ->\n    ).",
      message: "syntax error before: ')'",
    },
    startSeconds: 2,
  },
  fortran: {
    ...defaultResources,
    compile: ["gfortran", "-o", "main", "main.f90"],
    errorLine: /main\.f90:(?<line>\d+):/u,
    install: apt("gfortran libc6-dev"),
    run: nativeRun,
    smoke: {
      hello: "program main\n  write(*, '(A)') 'hello'\nend program",
      invalid: "program main\n  implicit none\n  print *, missing\nend program",
      message: "Symbol ‘missing’ at (1) has no IMPLICIT type",
    },
  },
  fsharp: {
    ...defaultResources,
    compile: [
      "dotnet",
      `${dotnetSdk}/FSharp/fsc.dll`,
      "--nologo",
      "--noframework",
      "--targetprofile:netcore",
      "--target:exe",
      "--debug:portable",
      "--optimize-",
      "--warn:0",
      "--flaterrors",
      ...dotnetDefines.map((symbol) => `--define:${symbol}`),
      `-r:${dotnetSdk}/FSharp/FSharp.Core.dll`,
      dotnetReferences,
      "-o:main.dll",
      "Program.fs",
    ],
    errorLine: /Program\.fs(?:\(|:line )(?<line>\d+)/u,
    files: dotnetFiles,
    install: dotnetInstall,
    run: dotnetRun,
    smoke: {
      hello: 'printfn "hello"',
      invalid: '\n\nprintfn "%d" missing',
      message: "The value or constructor 'missing' is not defined.",
    },
  },
  haskell: {
    ...defaultResources,
    compile: ["ghc", "-v0", "-o", "main", "Main.hs"],
    errorLine: /Main\.hs:(?<line>\d+):/u,
    errorMessage:
      /^(?:main: |Main\.hs:\d+:\d+: error:\s*(?:\[GHC-\d+\]\s*)?(?:•\s*)?)(?<message>[^\n]+)/mu,
    install: apt("ghc libc6-dev"),
    run: nativeRun,
    smoke: {
      hello: 'main = putStrLn "hello"',
      invalid: "\n\nmain = missing",
      message: "Variable not in scope: missing",
    },
  },
  julia: {
    ...defaultResources,
    errorLine: /main\.jl:(?<line>\d+)(?::|$)/mu,
    errorMessage:
      /^ERROR: (?:LoadError: )?(?:ParseError:\n[\s\S]*?^#[^\n]*?──[ \t]*)?(?<message>[^\n]+)/mu,
    install: `curl -fsSL https://julialang-s3.julialang.org/bin/linux/x64/${juliaSeries}/julia-${juliaVersion}-linux-x86_64.tar.gz -o julia.tar.gz && echo '3e43b510e4174d2cf711d181eeb6980f87116224eac9d8c9a0ec21d6ec8acad1  julia.tar.gz' | sha256sum -c - && mkdir -p /opt/julia && tar -xzf julia.tar.gz -C /opt/julia --strip-components=1 && rm julia.tar.gz`,
    run: [
      "env",
      "OPENBLAS_NUM_THREADS=1",
      "/opt/julia/bin/julia",
      "--startup-file=no",
      "--compile=min",
      "-O0",
      "main.jl",
    ],
    smoke: { hello: 'println("hello")', invalid: "\n\nx = )", message: "unexpected `)`" },
  },
  lua: {
    ...defaultResources,
    errorLine: /main\.lua:(?<line>\d+):/u,
    errorMessage: /^lua5\.4: main\.lua:\d+: (?<message>[^\n]+)/mu,
    install: apt("lua5.4"),
    run: ["lua5.4", "main.lua"],
    smoke: { hello: 'print("hello")', invalid: "\n\n)", message: "unexpected symbol near ')'" },
  },
  ocaml: {
    ...defaultResources,
    compile: ["ocamlc", "-o", "main", "main.ml"],
    errorLine: /"main\.ml", line (?<line>\d+),/u,
    install: apt("ocaml"),
    run: nativeRun,
    smoke: {
      hello: 'print_endline "hello"',
      invalid: "\n\nlet () = missing ()",
      message: "Unbound value missing",
    },
  },
  octave: {
    ...defaultResources,
    errorLine: /(?:near line |\bmain at line )(?<line>\d+)/u,
    errorMessage:
      /^(?:error: parse error near line [^\n]*\n\s*|error: )(?<message>[^\n]+?)(?= near line \d+|$)/mu,
    install: apt("octave"),
    run: ["octave-cli", "--norc", "--quiet", "main.m"],
    smoke: {
      hello: 'disp("hello");',
      invalid: "% Calculate the cost of four passes.\nprice = 3;\ntotal = 4 * );",
      message: "syntax error",
    },
  },
  pascal: {
    ...defaultResources,
    compile: ["fpc", "-v0", "-l-", "-omain", "main.pas"],
    errorLine: /main\.pas\((?<line>\d+),\d+\)\s+(?:Error|Fatal):/u,
    errorMessage: /^An unhandled exception occurred at .+:\n(?<message>.+)/mu,
    install: apt("fp-compiler"),
    run: nativeRun,
    smoke: {
      hello: "program Hello;\nbegin\n  writeln('hello');\nend.",
      invalid: "program Hello;\nbegin\n  missing;\nend.",
      message: 'Identifier not found "missing"',
    },
  },
  perl: {
    ...defaultResources,
    errorLine: /main\.pl line (?<line>\d+)/u,
    errorMessage: /^(?<message>[^\n]+?) at main\.pl line \d+(?:, (?<detail>[^\n]+))?/mu,
    install: apt("perl"),
    run: ["perl", "main.pl"],
    smoke: {
      hello: String.raw`print "hello\n";`,
      invalid: "\n\n)",
      message: 'syntax error, near ")"',
    },
  },
  prolog: {
    ...defaultResources,
    errorLine: /main\.pl:(?<line>\d+):/u,
    install: apt("swi-prolog-nox"),
    run: [
      "swipl",
      "--on-error=halt",
      "-q",
      "-f",
      "none",
      "-s",
      "main.pl",
      "-g",
      "main",
      "-t",
      "halt",
    ],
    smoke: {
      hello: "main :- writeln(hello).",
      invalid: "\n\nmain :- ).",
      message: "Syntax error: Illegal start of term",
    },
  },
  // oxlint-disable-next-line id-length -- R uses its canonical one-letter language ID.
  r: {
    ...defaultResources,
    errorLine: /main\.R:(?<line>\d+):/u,
    install: apt("r-base-core"),
    run: ["Rscript", "--vanilla", "-e", "source('main.R')"],
    smoke: { hello: String.raw`cat("hello\n")`, invalid: "\n\n)", message: "unexpected ')'" },
  },
  scala: {
    ...defaultResources,
    compile: [
      ...scalaJava,
      "/opt/scala/lib/scala.jar",
      "dotty.tools.dotc.Main",
      "-color:never",
      "-classpath",
      scalaLibrary,
      "Main.scala",
    ],
    errorLine: /Main\.scala:(?<line>\d+)/u,
    errorMessage:
      /^[ \t]*\|[ \t]*(?<message>[A-Za-z][^\n]*)(?:\n[ \t]*\|[ \t]*(?<detail>Required:[^\n]*))?/mu,
    install: `${apt("openjdk-25-jdk-headless")} && curl -fsSL ${scalaArchive} -o scala.tar.gz && echo '02bffb7cb800138fc78f54a42fa802feac50918d2202f58d4cd781abf6e953c9  scala.tar.gz' | sha256sum -c - && mkdir -p /opt/scala && tar -xzf scala.tar.gz -C /opt/scala --strip-components=1 && rm scala.tar.gz`,
    run: [...scalaJava, `.:${scalaLibrary}`, "Main"],
    smoke: {
      hello: 'object Main:\n  def main(args: Array[String]): Unit =\n    println("hello")',
      invalid: 'object Main:\n  def main(args: Array[String]): Unit =\n    val n: Int = "text"',
      message: 'Found: ("text" : String), Required: Int',
    },
  },
} satisfies Record<string, SandboxToolchain>;
