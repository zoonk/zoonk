import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { waitForTurn } from "../dev/queue.mts";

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
  { command: "node scripts/dev/typegen.mts", name: "route types" },
];

/**
 * Turborepo tasks, so a check whose files haven't changed since it last passed, here, in another
 * worktree or on CI, replays instead of running. `turbo.json` says which files each one reads.
 */
const CHECKS = [
  "//#lint",
  "typecheck",
  "check:types",
  "//#check:queries",
  "//#knip",
  "//#knip:production",
  "//#perf:styles",
  "//#check:source-rules",
  "i18n:lint",
  "eval:languages",
  "//#agent-rules:check",
  "//#check:store-contract",
  "//#verify:catalog",
  "//#check:copies",
  "//#check:lfs",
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

async function runFixes(): Promise<Failure[]> {
  const failures: Failure[] = [];

  for (const fix of FIXES) {
    // oxlint-disable-next-line no-await-in-loop -- Each fix waits for the one before it.
    failures.push(...(await run(fix)));
  }

  return failures;
}

/** CI replays nothing: a pass from a Mac doesn't show that a path's letter case works on Linux. */
async function runChecks(): Promise<boolean> {
  const options = [
    "--continue=always",
    "--output-logs=errors-only",
    "--concurrency=4",
    ...(process.env.CI ? ["--force"] : []),
  ];

  // Never synchronous: that would stop the turn's heartbeat, and others would take it for abandoned.
  const child = spawn("pnpm", ["exec", "turbo", "run", ...CHECKS, ...options], {
    cwd: ROOT,
    stdio: "inherit",
  });

  const exit: unknown[] = await once(child, "exit");
  return exit[0] === 0;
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

const turn = await waitForTurn();
Object.assign(process.env, turn?.environment);

const before = editedFiles();
const failed = await runFixes();
const after = editedFiles();

const rewritten = [...new Set([...before.keys(), ...after.keys()])].filter(
  (path) => before.get(path) !== after.get(path),
);

const passed = await runChecks();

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

process.exitCode = passed && failed.length === 0 && rewritten.length === 0 ? 0 : 1;
