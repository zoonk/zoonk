import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";

const RENDER_SCRIPT = join(import.meta.dirname, "render.mts");
const SPAWNING_TEST_TIMEOUT_MS = 60_000;
const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});

function render({ directory, log, task }: { directory: string; log: string; task: string }) {
  const job = `
    const { appendFileSync } = require("node:fs");
    appendFileSync(${JSON.stringify(log)}, "start ${task}\\n");
    setTimeout(() => appendFileSync(${JSON.stringify(log)}, "end ${task}\\n"), 1000);
  `;

  const { ZOONK_RENDER_TICKET: _ticket, ...environment } = process.env;

  const child = spawn(process.execPath, [RENDER_SCRIPT, "node", "--eval", job], {
    env: { ...environment, ZOONK_QUEUE_DIR: join(directory, "queue"), ZOONK_RENDER_TASK: task },
    stdio: "ignore",
  });

  return new Promise((resolve) => {
    child.once("exit", resolve);
  });
}

test("never renders two tasks at once", { timeout: SPAWNING_TEST_TIMEOUT_MS }, async () => {
  const directory = mkdtempSync(join(tmpdir(), "zoonk-render-"));
  directories.push(directory);
  const log = join(directory, "events.log");

  await expect(
    Promise.all(["game", "film", "game", "film"].map((task) => render({ directory, log, task }))),
  ).resolves.toStrictEqual([0, 0, 0, 0]);

  const running: string[] = [];

  for (const event of readFileSync(log, "utf8").trim().split("\n")) {
    const [moment, task = ""] = event.split(" ");

    if (moment === "start") {
      running.push(task);
    } else {
      running.splice(running.indexOf(task), 1);
    }

    expect(new Set(running).size).toBeLessThan(2);
  }
});
