import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");
const SECOND = 1000;

type Check = { command: string; name: string };

/** Each writes the fix for what it finds. They run in order, since several write the same files. */
const FIXES: Check[] = [
  { command: "node scripts/check/export-lists.mts", name: "package exports" },
  { command: "pnpm openapi:generate", name: "API contracts" },
  { command: "pnpm characters", name: "iOS and Android character acts" },
  { command: "pnpm i18n:extract", name: "web catalogs" },
  { command: "pnpm --filter @zoonk/i18n i18n:spacing", name: "translation spacing" },
  { command: "pnpm format:fix", name: "format" },
];

/** Lanes run side by side. Lint and the route types write the same files, so they share one. */
const CHECKS: Check[][] = [
  [
    { command: "pnpm lint", name: "lint and types" },
    {
      command: "pnpm turbo typecheck --filter='./apps/*' --continue --output-logs=errors-only",
      name: "route types",
    },
    { command: "node scripts/check/query-traps.mts", name: "query traps" },
  ],
  [
    { command: "pnpm knip", name: "unused code" },
    { command: "pnpm knip:production", name: "unused shipped code" },
    { command: "pnpm perf:styles", name: "stylesheets" },
  ],
  [
    { command: "node scripts/deploy/store-contract.mts", name: "apps in the stores" },
    { command: "pnpm agent-rules:check", name: "agent rules" },
    { command: "pnpm --filter evals eval:languages", name: "eval languages" },
  ],
  [
    {
      command: "pnpm exec vitest run apps/apple/scripts scripts/check scripts/verify",
      name: "source rules",
    },
    { command: "pnpm i18n:lint --continue --output-logs=errors-only", name: "translations" },
    { command: "pnpm verify:catalog", name: "catalog wording" },
    { command: "node scripts/verify/diff.mts --copies", name: "copied code" },
    { command: "git lfs fsck --pointers HEAD", name: "eval results and site pictures in LFS" },
  ],
];

type Failure = { name: string; output: string };

function run({ command, name }: Check): Promise<Failure[]> {
  const started = performance.now();
  const chunks: Buffer[] = [];
  const child = spawn(command, { cwd: ROOT, shell: true, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
  child.stderr.on("data", (chunk: Buffer) => chunks.push(chunk));

  return new Promise((done, reject) => {
    child.on("error", reject);

    child.on("close", (code) => {
      const seconds = ((performance.now() - started) / SECOND).toFixed(1);
      process.stdout.write(`${code === 0 ? "✓" : "✗"} ${name} (${seconds}s)\n`);

      done(
        code === 0
          ? []
          : [{ name: `${name}: ${command}`, output: Buffer.concat(chunks).toString() }],
      );
    });
  });
}

async function runInOrder(checks: Check[]): Promise<Failure[]> {
  const failures: Failure[] = [];

  for (const check of checks) {
    // oxlint-disable-next-line no-await-in-loop -- Each check in a lane waits for the one before it.
    failures.push(...(await run(check)));
  }

  return failures;
}

/** The content of every file that differs from the index, to tell what the fixes wrote. */
function editedFiles(): Map<string, string> {
  const paths = execFileSync("git", ["ls-files", "-z", "-m", "-o", "--exclude-standard"], {
    cwd: ROOT,
    encoding: "utf8",
  });

  return new Map(
    paths
      .split("\0")
      .filter((path) => statSync(join(ROOT, path), { throwIfNoEntry: false })?.isFile())
      .map((path) => [
        path,
        createHash("sha256")
          .update(readFileSync(join(ROOT, path)))
          .digest("hex"),
      ]),
  );
}

const before = editedFiles();
const unfixed = await runInOrder(FIXES);
const after = editedFiles();

const rewritten = [...new Set([...before.keys(), ...after.keys()])].filter(
  (path) => before.get(path) !== after.get(path),
);

const lanes = await Promise.all(CHECKS.map((lane) => runInOrder(lane)));
const failed = [...unfixed, ...lanes.flat()];

for (const { name, output } of failed) {
  process.stdout.write(`\n── ${name}\n\n${output.trim()}\n`);
}

if (rewritten.length > 0) {
  process.stdout.write(
    `\nFixed ${rewritten.length} files. Commit them:\n${rewritten.map((path) => `  ${path}`).join("\n")}\n`,
  );
}

if (failed.length > 0) {
  process.stdout.write(`\n${failed.length} failed: ${failed.map(({ name }) => name).join("; ")}\n`);
}

process.exitCode = failed.length + rewritten.length > 0 ? 1 : 0;
