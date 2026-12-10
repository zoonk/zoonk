import { describe, expect, it } from "vitest";
import { type ProcessSample, accountInterval, parseProcessList } from "./load-sample.mts";

const worktree = "/home/agent/worktrees/zoonk/cw-1";
const nested = `${worktree}/apps/apple/DerivedData/checkout`;
const other = "/home/agent/worktrees/zoonk/cw-12";

function sample(process: Partial<ProcessSample> & Pick<ProcessSample, "command" | "pid">) {
  return { cpuMs: 0, ppid: 1, rssKb: 0, ...process };
}

const agent = sample({ command: "claude --output-format stream-json", cpuMs: 9000, pid: 10 });

const shell = sample({
  command: `/bin/zsh -c cd ${worktree} && make`,
  cpuMs: 100,
  pid: 11,
  ppid: 10,
});

const compiler = sample({
  command: "/usr/bin/swift-frontend -frontend -c",
  cpuMs: 4000,
  pid: 12,
  ppid: 11,
});

const server = sample({ command: "next-server (v16.5.0)", cpuMs: 7000, pid: 20 });

describe("accounting a sample", () => {
  it("counts the CPU each process used since the last sample, and all of a new or reused process's", () => {
    const before = new Map([
      [agent.pid, { ...agent, cpuMs: 8000 }],
      [server.pid, { ...server, cpuMs: 9000 }],
    ]);

    const use = accountInterval({ after: [agent, server], before, roots: [] });

    expect(Object.fromEntries(use.kinds)).toStrictEqual({ agents: 1000, "web-server": 7000 });
  });

  it("gives a command its parent's kind, and a shell an agent starts its own kind", () => {
    const use = accountInterval({ after: [agent, shell, compiler], before: new Map(), roots: [] });

    expect(Object.fromEntries(use.kinds)).toStrictEqual({
      "agent-commands": 100,
      agents: 9000,
      "apple-build": 4000,
    });

    expect(Object.fromEntries(use.others)).toStrictEqual({ zsh: 100 });
  });

  it("charges a checkout through the command, then its parents, then a busy process's folder", () => {
    const folders = new Map([[server.pid, `${other}/apps/main`]]);
    const idle = sample({ command: "node", cpuMs: 100, pid: 30 });

    const use = accountInterval({
      after: [agent, shell, compiler, server, idle],
      before: new Map(),
      cwdOf: ({ pid }) => folders.get(pid) ?? worktree,
      roots: [worktree, other],
    });

    expect(
      Object.fromEntries(
        [...use.worktrees].map(([root, kinds]) => [root, Object.fromEntries(kinds)]),
      ),
    ).toStrictEqual({
      [other]: { "web-server": 7000 },
      [worktree]: { "agent-commands": 100, agents: 9000, "apple-build": 4000 },
    });
  });

  it("charges the most specific checkout a path names", () => {
    const build = sample({
      command: `xcodebuild -derivedDataPath ${nested}/Build`,
      cpuMs: 500,
      pid: 40,
    });

    const use = accountInterval({ after: [build], before: new Map(), roots: [worktree, nested] });

    expect([...use.worktrees.keys()]).toStrictEqual([nested]);
  });
});

describe(parseProcessList, () => {
  it("reads the columns ps prints, CPU time with hundredths included", () => {
    const output = [
      "  372     1 444:43.09  10864 /System/Library/Metadata.framework/Support/mds",
      " 1886  1885   0:28.80 2600000 next-build (v16.5.0)  ",
      "garbage",
    ].join("\n");

    expect(parseProcessList(output)).toStrictEqual([
      {
        command: "/System/Library/Metadata.framework/Support/mds",
        cpuMs: 26_683_090,
        pid: 372,
        ppid: 1,
        rssKb: 10_864,
      },
      { command: "next-build (v16.5.0)  ", cpuMs: 28_800, pid: 1886, ppid: 1885, rssKb: 2_600_000 },
    ]);
  });
});
