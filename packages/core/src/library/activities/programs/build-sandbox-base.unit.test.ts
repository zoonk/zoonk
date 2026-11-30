import { describe, expect, it, vi } from "vitest";
import { scriptedSandbox } from "./_test-utils/scripted-sandbox";
import { buildSandboxBase } from "./build-sandbox-base";
import { createSandboxDriver, sandboxBase } from "./sandbox-driver";

// Stub the remote VM so the checks see scripted program output.
vi.mock("./sandbox-driver", () => ({ createSandboxDriver: vi.fn(), sandboxBase: vi.fn() }));

function verifyBashFork({
  alreadyVerified = false,
  diagnostic = "main.sh: line 3: syntax error near unexpected token `)'",
  helloError = "",
}: {
  alreadyVerified?: boolean;
  diagnostic?: string;
  helloError?: string;
}) {
  const hello = scriptedSandbox({ run: { stderr: helloError, stdout: "hello\n" } });
  const invalid = scriptedSandbox({ run: { exitCode: 1, stderr: diagnostic } });
  const isolation = scriptedSandbox({ compile: { exitCode: 137 } });
  const programs = [hello, invalid, isolation].values();
  const active = { program: hello };
  const markVerified = vi.fn<Awaited<ReturnType<typeof sandboxBase>>["markVerified"]>();
  const fork = vi.fn<ReturnType<typeof createSandboxDriver>["fork"]>();
  const stop = vi.fn<() => Promise<void>>();

  fork.mockResolvedValue({
    read: (path) => active.program.read(path),
    run: (command) => active.program.run(command),
    stop,
    write: (files) => {
      active.program = programs.next().value ?? isolation;
      return active.program.write(files);
    },
  });

  vi.mocked(createSandboxDriver).mockReturnValue({ fork, reuse: vi.fn() });

  vi.mocked(sandboxBase).mockResolvedValue({
    alreadyBuilt: true,
    alreadyVerified,
    install: vi.fn(),
    markVerified,
    seal: vi.fn(),
    stop: vi.fn(),
  });

  return { fork, markVerified, smoke: buildSandboxBase({ language: "bash" }), stop };
}

describe(buildSandboxBase, () => {
  it.each([
    [{ diagnostic: "main.sh: line 3: unexpected failure" }, /syntax smoke .*unexpected failure/u],
    [{ helloError: "startup warning" }, /hello smoke .*startup warning/u],
  ] as const)("rejects a fork with %o and deletes it", async (setup, reason) => {
    const { markVerified, smoke, stop } = verifyBashFork(setup);

    await expect(smoke).rejects.toThrow(reason);
    expect(markVerified).not.toHaveBeenCalled();
    expect(stop).toHaveBeenCalledOnce();
  });

  it("marks a base verified once a fork passes every check", async () => {
    const { markVerified, smoke, stop } = verifyBashFork({});

    await expect(smoke).resolves.toBeUndefined();
    expect(markVerified).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
  });

  it("doesn't fork a base that already passed", async () => {
    const { fork, markVerified, smoke } = verifyBashFork({ alreadyVerified: true });

    await expect(smoke).resolves.toBeUndefined();
    expect(fork).not.toHaveBeenCalled();
    expect(markVerified).not.toHaveBeenCalled();
  });
});
