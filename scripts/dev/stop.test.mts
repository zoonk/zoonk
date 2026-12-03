import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "vitest";
import { findStack } from "./stop.mts";

const checkout = "/work/zoonk";

/** What `lsof` finds: processes working in the checkout's root or directly in one of its apps. */
function rootPids({
  processes,
  root,
}: {
  processes: { directory: string; pid: number }[];
  root: string;
}) {
  return processes
    .filter(({ directory }) => directory === root || dirname(directory) === `${root}/apps`)
    .map(({ pid }) => pid);
}

test("the stack is this checkout's launcher and the app servers it started", () => {
  const processes = [
    {
      command: "/usr/local/bin/node scripts/dev/start.mts --production",
      directory: checkout,
      parent: 100,
      pid: 1,
    },
    { command: "sh -c node scripts/dev/start.mts", directory: checkout, parent: 101, pid: 2 },
    { command: "node scripts/dev/start.mts", directory: "/work/zoonk-other", parent: 103, pid: 3 },
    { command: "turbo start", directory: checkout, parent: 1, pid: 10 },
    { command: "next-server (v16.2.0)", directory: `${checkout}/apps/main`, parent: 10, pid: 4 },
    {
      command: "node ../../scripts/dev/run-service.mts api",
      directory: `${checkout}/apps/api`,
      parent: 10,
      pid: 5,
    },
    {
      command: "next-server (v16.2.0)",
      directory: "/work/zoonk-other/apps/main",
      parent: 3,
      pid: 6,
    },
    { command: "node vitest run", directory: `${checkout}/apps/main`, parent: 10, pid: 7 },
    { command: "turbo build:e2e", directory: checkout, parent: 102, pid: 20 },
    { command: "next build", directory: `${checkout}/apps/main`, parent: 20, pid: 21 },
  ];

  const commands = (pids: number[]) =>
    new Map(
      processes.filter(({ pid }) => pids.includes(pid)).map(({ command, pid }) => [pid, command]),
    );

  const { launchers, services } = findStack({
    checkout,
    commands,
    parents: () => new Map(processes.map(({ parent, pid }) => [pid, parent])),
    rootPids: (root) => rootPids({ processes, root }),
  });

  expect(launchers).toStrictEqual([1]);
  expect(services).toStrictEqual([4, 5]);
});

test("a service run on its own is a launcher, and another checkout's is left alone", () => {
  const processes = [
    {
      command: "node /pnpm.cjs --filter playground dev",
      directory: checkout,
      parent: 100,
      pid: 30,
    },
    {
      command: "node ../../scripts/dev/run-service.mts playground",
      directory: `${checkout}/apps/playground`,
      parent: 30,
      pid: 31,
    },
    {
      command: "node /portless.js run --name playground pnpm run dev:app",
      directory: `${checkout}/apps/playground`,
      parent: 31,
      pid: 32,
    },
    {
      command: "next-server (v16.2.0)",
      directory: `${checkout}/apps/playground`,
      parent: 32,
      pid: 33,
    },
    {
      command: "node ../../scripts/dev/run-service.mts main",
      directory: "/work/zoonk-other/apps/main",
      parent: 101,
      pid: 40,
    },
    {
      command: "next-server (v16.2.0)",
      directory: "/work/zoonk-other/apps/main",
      parent: 40,
      pid: 41,
    },
  ];

  const { launchers, services } = findStack({
    checkout,
    commands: (pids) =>
      new Map(
        processes.filter(({ pid }) => pids.includes(pid)).map(({ command, pid }) => [pid, command]),
      ),
    parents: () => new Map(processes.map(({ parent, pid }) => [pid, parent])),
    rootPids: (root) => rootPids({ processes, root }),
  });

  expect(launchers).toStrictEqual([31]);
  expect(services).toStrictEqual([33]);
});

test("unrelated process arguments cannot prevent stopping", async () => {
  const directory = await mkdtemp(join(tmpdir(), "zoonk-stop-"));

  try {
    await Promise.all([
      writeFile(
        join(directory, "ps"),
        '#!/bin/sh\ncase "$*" in\n  *-axo*command=*) head -c 2097152 /dev/zero ;;\n  *) exit 1 ;;\nesac\n',
        { mode: 0o755 },
      ),
      writeFile(join(directory, "lsof"), "#!/bin/sh\nexit 1\n", { mode: 0o755 }),
    ]);

    const { stdout } = await promisify(execFile)(process.execPath, ["scripts/dev/stop.mts"], {
      env: { ...process.env, PATH: `${directory}:${process.env.PATH}` },
    });

    expect(stdout).toContain("No dev server runs");
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
});
