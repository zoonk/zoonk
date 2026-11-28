import { expect, test } from "vitest";
import { findStack } from "./stop.mts";

const checkout = "/work/zoonk";

test("the stack is this checkout's launcher and app servers, never another checkout's", () => {
  const processes = [
    {
      command: "/usr/local/bin/node scripts/dev/start.mts --production",
      directory: checkout,
      pid: 1,
    },
    { command: "sh -c node scripts/dev/start.mts", directory: checkout, pid: 2 },
    { command: "node scripts/dev/start.mts", directory: "/work/zoonk-other", pid: 3 },
    { command: "next-server (v16.2.0)", directory: `${checkout}/apps/main`, pid: 4 },
    {
      command: "node ../../scripts/dev/run-service.mts api",
      directory: `${checkout}/apps/api`,
      pid: 5,
    },
    { command: "next-server (v16.2.0)", directory: "/work/zoonk-other/apps/main", pid: 6 },
    { command: "node vitest run", directory: `${checkout}/apps/main`, pid: 7 },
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
