import "server-only";
import { MS_PER_HOUR, MS_PER_SECOND } from "@zoonk/utils/date";
import { type SandboxLanguage } from "./program-languages";
import {
  type SandboxToolchain,
  apt,
  defaultResources,
  dotnetDefines,
  dotnetFiles,
  dotnetGenerators,
  dotnetInstall,
  dotnetReferences,
  dotnetRun,
  dotnetSdk,
  nativeRun,
} from "./sandbox-toolchain";
import { PINNED_SANDBOX_TOOLCHAINS } from "./sandbox-toolchain-versions";
import { SUPPLEMENTAL_SANDBOX_TOOLCHAINS } from "./supplemental-sandbox-toolchains";

const { version: kotlinVersion } = PINNED_SANDBOX_TOOLCHAINS.kotlin;
const { version: swiftVersion } = PINNED_SANDBOX_TOOLCHAINS.swift;
const swiftArchive = `https://download.swift.org/swift-${swiftVersion}-release/ubuntu2604/swift-${swiftVersion}-RELEASE/swift-${swiftVersion}-RELEASE-ubuntu26.04.tar.gz`;

const kotlinArchive = `https://github.com/JetBrains/kotlin/releases/download/v${kotlinVersion}/kotlin-compiler-${kotlinVersion}.zip`;

export const SANDBOX_TOOLCHAINS: Record<SandboxLanguage, SandboxToolchain> = {
  ...SUPPLEMENTAL_SANDBOX_TOOLCHAINS,
  cpp: {
    ...defaultResources,
    compile: ["g++", "-std=c++23", "-o", "main", "main.cpp"],
    errorLine: /main\.cpp:(?<line>\d+):/u,
    errorMessage: /^[ \t]*what\(\):[ \t]+(?<message>[^\n]+)/mu,
    install: apt("g++"),
    run: nativeRun,
    smoke: {
      hello: '#include <iostream>\nint main() { std::cout << "hello\\n"; }',
      invalid: "\n\nint main() { missing; }",
      message: "‘missing’ was not declared in this scope",
    },
  },
  csharp: {
    ...defaultResources,
    compile: [
      "dotnet",
      `${dotnetSdk}/Roslyn/bincore/csc.dll`,
      "-nologo",
      "-noconfig",
      "-nostdlib",
      "-target:exe",
      "-debug:portable",
      `-define:${dotnetDefines.join(";")}`,
      "-warn:0",
      dotnetReferences,
      dotnetGenerators,
      "-out:main.dll",
      "GlobalUsings.cs",
      "Program.cs",
    ],
    errorLine: /Program\.cs(?:\(|:line )(?<line>\d+)/u,
    files: {
      ...dotnetFiles,
      // The `using`s a project's ImplicitUsings adds, which lessons written for `dotnet new console` rely on.
      "GlobalUsings.cs": [
        "System",
        "System.Collections.Generic",
        "System.IO",
        "System.Linq",
        "System.Net.Http",
        "System.Threading",
        "System.Threading.Tasks",
      ]
        .map((namespace) => `global using ${namespace};`)
        .join("\n"),
    },
    install: dotnetInstall,
    run: dotnetRun,
    smoke: {
      hello: 'Console.WriteLine("hello");',
      invalid: "\n\nMissing();",
      message: "The name 'Missing' does not exist in the current context",
    },
  },
  go: {
    ...defaultResources,
    compile: ["go", "build", "-o", "main", "main.go"],
    errorLine: /main\.go:(?<line>\d+)/u,
    install: apt("golang-go"),
    run: nativeRun,
    smoke: {
      hello: 'package main\nimport "fmt"\nfunc main() { fmt.Println("hello") }',
      invalid: "package main\n\nfunc main() { missing() }",
      message: "undefined: missing",
    },
    // A cold build cache compiles fmt alone for longer than the compile limit at one vCPU.
    warm: "go build std",
  },
  java: {
    ...defaultResources,
    compile: ["javac", "Main.java"],
    errorLine: /(?:Main\.java:)(?<line>\d+)/u,
    install: apt("openjdk-25-jdk-headless"),
    run: ["java", "-XX:TieredStopAtLevel=1", "Main"],
    smoke: {
      hello:
        'class Main { public static void main(String[] args) { System.out.println("hello"); } }',
      invalid: "\n\nclass Main { public static void main(String[] args) { missing(); } }",
      message: "cannot find symbol",
    },
  },
  kotlin: {
    ...defaultResources,
    compile: ["/opt/kotlinc/bin/kotlinc", "Main.kt", "-d", "main.jar"],
    errorLine: /Main\.kt:(?<line>\d+)/u,
    install: `${apt("openjdk-25-jdk-headless unzip")} && curl -fsSL ${kotlinArchive} -o kotlin.zip && echo 'eed3e0c994d7588d27f74e80c5623a97118006d78ed2c5bb756af97903815a27  kotlin.zip' | sha256sum -c - && unzip -q -o kotlin.zip -d /opt && rm kotlin.zip`,
    run: ["/opt/kotlinc/bin/kotlinr", "-classpath", "main.jar", "MainKt"],
    smoke: {
      hello: 'fun main() { println("hello") }',
      invalid: "\n\nfun main() { missing() }",
      message: "unresolved reference 'missing'.",
    },
    vcpus: 2,
  },
  php: {
    ...defaultResources,
    errorLine: /main\.php(?::| on line )(?<line>\d+)/u,
    errorMessage:
      /^(?:Parse error: |Fatal error: (?:Uncaught \w+: )?)(?<message>[^\n]+?) in [^\n]*main\.php(?: on line |:)\d+$/mu,
    install: apt("php-cli"),
    run: ["php", "-n", "-d", "display_errors=stderr", "-d", "log_errors=0", "main.php"],
    smoke: {
      hello: String.raw`<?php echo "hello\n";`,
      invalid: "<?php\n\necho ;",
      message: 'syntax error, unexpected token ";"',
    },
  },
  ruby: {
    ...defaultResources,
    errorLine: /main\.rb:(?<line>\d+)/u,
    errorMessage: /^main\.rb:\d+:in [^\n]+?': (?<message>[^\n]+)/mu,
    install: apt("ruby"),
    run: ["ruby", "main.rb"],
    smoke: {
      hello: 'puts "hello"',
      invalid: "\n\n)",
      message: "syntax error, unexpected ')' (SyntaxError)",
    },
  },
  rust: {
    ...defaultResources,
    compile: ["rustc", "-o", "main", "main.rs"],
    errorLine: /main\.rs:(?<line>\d+):/u,
    errorMessage: /panicked at [^\n]+:\n(?<message>[^\n]+)/u,
    install: apt("rustc gcc"),
    run: nativeRun,
    smoke: {
      hello: 'fn main() { println!("hello"); }',
      invalid: "\n\nfn main() { missing(); }",
      message: "cannot find function `missing` in this scope",
    },
  },
  swift: {
    ...defaultResources,
    compile: ["/opt/swift/usr/bin/swiftc", "-o", "main", "main.swift"],
    errorLine: /main\.swift:(?<line>\d+):/u,
    install: `${apt("binutils binutils-gold libc6-dev libcurl4-openssl-dev libedit2 libgcc-15-dev libpython3-dev libsqlite3-0 libstdc++-15-dev libxml2-dev libncurses-dev libz3-dev pkg-config zlib1g-dev")} && mkdir -p /opt/swift && curl -fsSL ${swiftArchive} -o swift.tar.gz && echo '0e408a922a6f00955cbc61ef7a1c40cee3bdbbecb7d50b98ad9aa3b943045613  swift.tar.gz' | sha256sum -c - && tar -xzf swift.tar.gz -C /opt/swift --strip-components=1 && rm swift.tar.gz`,
    run: nativeRun,
    smoke: {
      hello: 'print("hello")',
      invalid: "\n\nmissing()",
      message: "cannot find 'missing' in scope",
    },
  },
  typescript: {
    ...defaultResources,
    compile: [
      "node",
      "/opt/typescript/node_modules/typescript/bin/tsc",
      "--target",
      "ES2025",
      "--sourceMap",
      "--module",
      "commonjs",
      "--noEmitOnError",
      "main.ts",
    ],
    errorLine: /main\.ts[(:](?<line>\d+)/u,
    errorMessage: /^[ \t]*\^+\n\n?(?<message>[^\n]+)/mu,
    install: `npm install --prefix /opt/typescript --no-audit --no-fund --ignore-scripts typescript@${PINNED_SANDBOX_TOOLCHAINS.typescript.version}`,
    run: ["node", "--enable-source-maps", "main.js"],
    smoke: {
      hello: [
        'const words = ["world", "hello"].toSorted();',
        "const groups = Object.groupBy(words, word => word[0]);",
        "const all = new Set(groups.h).union(new Set(groups.w));",
        'const match = new RegExp(RegExp.escape("hello"));',
        "Promise.try(() => all.values().toArray().findLast(word => match.test(word))).then(console.log);",
      ].join("\n"),
      invalid: '\n\nconst x: number = "text";',
      message: "Type 'string' is not assignable to type 'number'.",
    },
    warm: `node -e 'require("node:assert/strict").match(process.version, /^v24[.]/)'`,
  },
};

export const SANDBOX_IDLE_MS = 120_000;
export const SANDBOX_FORK_MS = 5000;
const SANDBOX_RUN_SECONDS = 3;
const SANDBOX_OVERHEAD_MS = 12_000;
const COMPILE_SECONDS = { 1: 10, 2: 20 } as const;
const CPU_MICROS_PER_HOUR = 128_000;
const MEMORY_MICROS_PER_GB_HOUR = 21_200;
const GB_PER_VCPU = 2;
const CREATION_MICROS = 0.6;

export function compileSeconds(language: SandboxLanguage) {
  const toolchain = SANDBOX_TOOLCHAINS[language];
  return toolchain.compile ? COMPILE_SECONDS[toolchain.vcpus] : 0;
}

export function runSeconds(language: SandboxLanguage) {
  return SANDBOX_RUN_SECONDS + (SANDBOX_TOOLCHAINS[language].startSeconds ?? 0);
}

export function runBudgetMs(language: SandboxLanguage) {
  return (compileSeconds(language) + runSeconds(language)) * MS_PER_SECOND + SANDBOX_OVERHEAD_MS;
}

export function sandboxCostMicros(language: SandboxLanguage) {
  const { vcpus } = SANDBOX_TOOLCHAINS[language];
  const busyMs = runBudgetMs(language) + SANDBOX_FORK_MS;
  const cpuMicros = (busyMs / MS_PER_HOUR) * CPU_MICROS_PER_HOUR * vcpus;

  const memoryMicros =
    ((busyMs + SANDBOX_IDLE_MS) / MS_PER_HOUR) * MEMORY_MICROS_PER_GB_HOUR * GB_PER_VCPU * vcpus;

  return Math.ceil(cpuMicros + memoryMicros + CREATION_MICROS);
}
