import { expect, test } from "vitest";
import { findStack } from "./stop.mts";

const checkout = "/work/zoonk";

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

  const { launchers, services } = findStack({ checkout, processes });

  const started = (list: typeof processes) =>
    list.map(({ command, directory }) => `${directory}: ${command}`);

  expect(started(launchers)).toStrictEqual([
    `${checkout}: /usr/local/bin/node scripts/dev/start.mts --production`,
  ]);

  expect(started(services)).toStrictEqual([
    `${checkout}/apps/main: next-server (v16.2.0)`,
    `${checkout}/apps/api: node ../../scripts/dev/run-service.mts api`,
  ]);
});
