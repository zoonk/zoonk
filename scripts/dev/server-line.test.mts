import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const TEST_TIMEOUT_MS = 60_000;
const WAITING_CHECK_MS = 3000;
const LINE = pathToFileURL(join(import.meta.dirname, "server-line.mts")).href;
const directory = mkdtempSync(join(tmpdir(), "zoonk-servers-"));
const stacks: ChildProcess[] = [];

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
        ZOONK_QUEUE_STACKS: "1",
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

afterEach(async () => {
  await Promise.all(stacks.splice(0).map((child) => stop(child)));
  rmSync(directory, { force: true, recursive: true });
});

describe("the line for servers", { timeout: TEST_TIMEOUT_MS }, () => {
  it("starts one more stack only when another stops, however it stopped", async () => {
    const first = startStack();
    await first.serving;
    const second = startStack();
    await sleep(WAITING_CHECK_MS);

    expect(second.state.serves).toBe(false);

    await stop(first.child);
    await second.serving;

    expect(second.state.serves).toBe(true);
  });

  it("lets a release's servers start past the limit and past its own hold", async () => {
    await startStack().serving;
    writeFileSync(join(directory, "release-first"), "");
    const release = startStack({ ticket: "release" });
    await release.serving;

    expect(release.state.serves).toBe(true);
  });
});
