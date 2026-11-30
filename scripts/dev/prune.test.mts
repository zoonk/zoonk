import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RouteStore } from "portless";
import { afterEach, expect, test, vi } from "vitest";
import { prunePortless } from "./prune.mts";

vi.mock("node:child_process", { spy: true });

afterEach(() => vi.restoreAllMocks());

test("prunes the route store before bringing back its previously configured proxy", () => {
  const stateDirectory = mkdtempSync(join(tmpdir(), "zoonk-portless-prune-"));
  const state = new RouteStore(stateDirectory);
  writeFileSync(state.portFilePath, "1356");
  const command = vi.mocked(execFileSync).mockReturnValue(Buffer.alloc(0));

  try {
    prunePortless({
      currentDirectory: process.cwd(),
      environment: { PORTLESS_LAN: "1", PORTLESS_STATE_DIR: stateDirectory },
    });

    expect(command.mock.calls.map(([, args]) => args)).toStrictEqual([
      ["exec", "portless", "prune"],
      ["exec", "portless", "proxy", "start", "--skip-trust"],
    ]);
  } finally {
    rmSync(stateDirectory, { force: true, recursive: true });
  }
});

test("leaves a mode without a proxy or live apps stopped", () => {
  const stateDirectory = mkdtempSync(join(tmpdir(), "zoonk-portless-prune-"));
  const command = vi.mocked(execFileSync).mockReturnValue(Buffer.alloc(0));

  try {
    prunePortless({
      currentDirectory: process.cwd(),
      environment: { PORTLESS_STATE_DIR: stateDirectory },
    });

    expect(command.mock.calls.map(([, args]) => args)).toStrictEqual([
      ["exec", "portless", "prune"],
    ]);
  } finally {
    rmSync(stateDirectory, { force: true, recursive: true });
  }
});
