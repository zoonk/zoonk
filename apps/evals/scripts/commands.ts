import { stdout } from "node:process";

const COMMANDS = [
  [
    "eval:run",
    "Run tasks on models and print the table; --saved reads saved results without calling a model",
  ],
  [
    "eval:compare",
    "Run a comparison: freeze, generate, check, read blind, verify, decide (spends; forecast first)",
  ],
  [
    "eval:comparison",
    "Read a sealed comparison (list, report, case) and record the owner's part (page, import, reveal, rule)",
  ],
  [
    "eval:listen",
    "Write a page of audio clips to listen to, from saved language-audio runs or new text",
  ],
  [
    "eval:audit",
    "List model choices to recheck: chain models never run, missing families, cheaper code-checked matches",
  ],
  ["eval:languages", "Check every task has English and Portuguese cases"],
  ["eval:spoken-grading", "Grade the real-voice recordings the way lessons do"],
  ["eval:gate-rates", "How often each lesson writer passed its quality review in production"],
  [
    "eval:lesson-pipeline",
    "Plan, write, check and review frozen real lessons end to end; report rates and costs (spends)",
  ],
  ["sample:production", "Sample real inputs from a local database into datasets/"],
  ["sample:library", "Sample published Library lessons as eval cases"],
] as const;

const width = Math.max(...COMMANDS.map(([name]) => name.length));

stdout.write(
  [
    "Evals runs from the command line. From the repository root:",
    "",
    ...COMMANDS.map(([name, summary]) => `  pnpm --filter evals ${name.padEnd(width)}  ${summary}`),
    "",
    "Every option is in apps/evals/running-evals.md.",
    "",
  ].join("\n"),
);
