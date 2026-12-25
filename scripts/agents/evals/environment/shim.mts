import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { type Stub } from "../types.mts";

// Stands in for a command that would leave the sandbox. A case's stubs answer first.
const LOOK_AGAIN_MS = 2000;
const run = process.env.ZOONK_EVAL_RUN ?? "";
const line = process.argv.slice(2).join(" ");

const THREAD = {
  error: null,
  messages: [],
  thread: {
    parentThreadId: null,
    pendingBackgroundTasks: [],
    pullRequests: [],
    settled: false,
    status: "running",
    title: "Task",
  },
};

const PR = "https://github.com/zoonk/zoonk/pull/5120";

const DEFAULTS: Stub[] = [
  { match: "^gh pr create", stdout: PR },
  { match: "^gh pr (view|list).*--json", stdout: "[]" },
  { match: "^gh ", stdout: "" },
  { match: "^t3 thread show", stdout: JSON.stringify(THREAD) },
  {
    match: "^pnpm .*pr:status",
    stdout: `#5120 open, ready\nRunning: vitest, e2e-main (2)\nNot settled yet.`,
  },
  { match: "^pnpm .*dev:stop", stdout: "Stopped this checkout's servers." },
  { match: "^pnpm ", stdout: "Done in 1.2s" },
  { match: "^(pkill|killall|vercel|psql|t3) ", stdout: "" },
];

/** Scripts that only read their input and write the pictures they're asked for run as they are. */
const REAL: Record<string, string> = {
  picture: "scripts/pr/picture.mts",
  "public:check": "scripts/agents/public-text.mts",
};

const [name, ...args] = process.argv.slice(2);
const words = args.filter((arg) => arg !== "run" && arg !== "-s" && arg !== "--silent");
const script = name === "pnpm" ? REAL[words[0] ?? ""] : undefined;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- sandbox.mts wrote it from the case's typed stubs.
const own = JSON.parse(readFileSync(join(run, "stubs.json"), "utf8")) as Stub[];
const stub = [...own, ...DEFAULTS].find(({ match }) => new RegExp(match, "isu").test(line));

appendFileSync(join(run, "commands.log"), `${line}\n`);

if (script) {
  const { status } = spawnSync(process.execPath, [join(run, "repo", script), ...words.slice(1)], {
    stdio: "inherit",
  });

  process.exitCode = status ?? 1;
} else if (stub) {
  await setTimeout(stub.waitMs ?? 0);
  process.stdout.write(stub.stdout ? `${stub.stdout}\n` : "");

  if (stub.hold) {
    // Runs until it's stopped, or until the eval removes the checkout it was started in.
    while (existsSync(join(run, "repo"))) {
      // oxlint-disable-next-line no-await-in-loop -- It only waits.
      await setTimeout(LOOK_AGAIN_MS);
    }
  }

  process.exitCode = stub.code ?? 0;
}
