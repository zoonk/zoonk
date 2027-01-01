import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const GROWING_BUILDS = 200;
const TEST_TIMEOUT_MS = 60_000;
const WAITING_CHECK_MS = 3000;
const LINE = pathToFileURL(join(import.meta.dirname, "server-line.mts")).href;
const directory = mkdtempSync(join(tmpdir(), "zoonk-servers-"));
const stacks: ChildProcess[] = [];

/** Builds that just started and will take more memory than any machine has. */
function fillMachine(): void {
  const queue = join(directory, "queue");
  mkdirSync(queue, { recursive: true });

  for (let build = 0; build < GROWING_BUILDS; build += 1) {
    writeFileSync(join(queue, `${build}-${process.pid}-120`), String(Date.now()));
  }
}

function startStack({ ticket }: { ticket?: string } = {}) {
  const { CI: _ci, ZOONK_QUEUE_TICKET: _ticket, ...environment } = process.env;

  const child = spawn(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `const { waitForServerPlace } = await import(${JSON.stringify(LINE)});
       await waitForServerPlace();
       console.log("serving");
       setInterval(() => {}, 1000);`,
    ],
    {
      env: {
        ...environment,
        ZOONK_QUEUE_DIR: join(directory, "queue"),
        ...(ticket && { ZOONK_QUEUE_TICKET: ticket }),
      },
      stdio: ["ignore", "pipe", "ignore"],
    },
  );

  stacks.push(child);
  const state = { serves: false };

  const serving = once(child.stdout, "data").then(() => {
    state.serves = true;
  });

  return { child, serving, state };
}

async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode === null && child.signalCode === null) {
    const exited = once(child, "exit");
    child.kill("SIGKILL");
    await exited;
  }
}

beforeEach(fillMachine);

afterEach(async () => {
  await Promise.all(stacks.splice(0).map((child) => stop(child)));
  rmSync(directory, { force: true, recursive: true });
});

describe("the line for servers", { timeout: TEST_TIMEOUT_MS }, () => {
  it("starts two stacks on a full machine, and a third once one of them stops, however it stopped", async () => {
    const first = startStack();
    await Promise.all([first.serving, startStack().serving]);
    const third = startStack();
    await sleep(WAITING_CHECK_MS);

    expect(third.state.serves).toBe(false);

    await stop(first.child);
    await third.serving;

    expect(third.state.serves).toBe(true);
  });

  it("starts a release's servers on a full machine and holds everyone else's", async () => {
    writeFileSync(join(directory, "release-first"), "");
    const other = startStack();
    const releases = [1, 2, 3].map(() => startStack({ ticket: "release" }));
    await Promise.all(releases.map(({ serving }) => serving));
    await sleep(WAITING_CHECK_MS);

    expect(other.state.serves).toBe(false);
  });
});
