import { afterEach, describe, expect, it, vi } from "vitest";
import { scriptedSandbox } from "./_test-utils/scripted-sandbox";
import { buildSandboxBase } from "./build-sandbox-base";
import { createSandboxDriver, sandboxBase } from "./sandbox-driver";

// Stub the remote VM so the gate sees reproducible run times.
vi.mock("./sandbox-driver", () => ({ createSandboxDriver: vi.fn(), sandboxBase: vi.fn() }));

function verifyBashFork({
  diagnostic = "main.sh: line 3: syntax error near unexpected token `)'",
  helloError = "",
  helloMs = 0,
  stdoutReadMs = 0,
}: {
  diagnostic?: string;
  helloError?: string;
  helloMs?: number;
  stdoutReadMs?: number;
}) {
  vi.useFakeTimers({ toFake: ["performance"] });

  const hello = scriptedSandbox({ run: { stderr: helloError, stdout: "hello\n" } });
  const invalid = scriptedSandbox({ run: { exitCode: 1, stderr: diagnostic } });
  const isolation = scriptedSandbox({ compile: { exitCode: 137 } });
  const programs = [hello, invalid, isolation].values();
  const active = { program: hello };
  const markVerified = vi.fn<Awaited<ReturnType<typeof sandboxBase>>["markVerified"]>();

  const stop = vi.fn<() => Promise<void>>();

  const sandbox = {
    read: (path: string) => {
      if (path.endsWith("/run.seconds")) {
        return Promise.resolve((helloMs / 1000).toFixed(3));
      }

      if (path.endsWith("/run.stdout")) {
        vi.advanceTimersByTime(stdoutReadMs);
      }

      return active.program.read(path);
    },
    run: (command: Parameters<typeof hello.run>[0]) =>
      active.program.run(
        command.cmd === "/bin/bash" ? { ...command, args: command.args.slice(4) } : command,
      ),
    stop,
    write: (files: Parameters<typeof hello.write>[0]) => {
      active.program = programs.next().value ?? isolation;
      return active.program.write(files);
    },
  };

  vi.mocked(createSandboxDriver).mockReturnValue({ fork: async () => sandbox, reuse: vi.fn() });

  vi.mocked(sandboxBase).mockResolvedValue({
    alreadyBuilt: true,
    alreadyVerified: false,
    install: vi.fn(),
    markVerified,
    seal: vi.fn(),
    stop: vi.fn(),
  });

  return { markVerified, smoke: buildSandboxBase({ language: "bash", verifyFork: "all" }), stop };
}

describe(buildSandboxBase, () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    [{ diagnostic: "main.sh: line 3: unexpected failure" }, /syntax smoke .*unexpected failure/u],
    [{ helloError: "startup warning" }, /hello smoke .*startup warning/u],
    [{ helloMs: 1501 }, /hello run took 1501 ms of its 3000 ms limit/u],
  ] as const)("rejects a fork with %o and deletes it", async (setup, reason) => {
    const { markVerified, smoke, stop } = verifyBashFork(setup);

    await expect(smoke).rejects.toThrow(reason);
    expect(markVerified).not.toHaveBeenCalled();
    expect(stop).toHaveBeenCalledOnce();
  });

  it("marks a responsive fork as verified even when stdout transfer takes longer", async () => {
    const { markVerified, smoke, stop } = verifyBashFork({ helloMs: 500, stdoutReadMs: 2000 });

    await expect(smoke).resolves.toBeUndefined();
    expect(markVerified).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
  });
});
