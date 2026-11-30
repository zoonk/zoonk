import { describe, expect, it, vi } from "vitest";
import { scriptedSandbox } from "./_test-utils/scripted-sandbox";
import { buildSandboxBase } from "./build-sandbox-base";
import { createSandboxDriver, sandboxBase } from "./sandbox-driver";

// Stub the remote VM so the checks see scripted program output.
vi.mock("./sandbox-driver", () => ({ createSandboxDriver: vi.fn(), sandboxBase: vi.fn() }));

function verifyBashFork({
  diagnostic = "main.sh: line 3: syntax error near unexpected token `)'",
  helloError = "",
}: {
  diagnostic?: string;
  helloError?: string;
}) {
  const hello = scriptedSandbox({ run: { stderr: helloError, stdout: "hello\n" } });
  const invalid = scriptedSandbox({ run: { exitCode: 1, stderr: diagnostic } });
  const isolation = scriptedSandbox({ compile: { exitCode: 137 } });
  const programs = [hello, invalid, isolation].values();
  const active = { program: hello };
  const stop = vi.fn<() => Promise<void>>();

  vi.mocked(createSandboxDriver).mockReturnValue({
    fork: () =>
      Promise.resolve({
        read: (path) => active.program.read(path),
        run: (command) => active.program.run(command),
        stop,
        write: (files) => {
          active.program = programs.next().value ?? isolation;
          return active.program.write(files);
        },
      }),
    reuse: vi.fn(),
  });

  vi.mocked(sandboxBase).mockResolvedValue({
    alreadyBuilt: true,
    install: vi.fn(),
    seal: vi.fn(),
    stop: vi.fn(),
  });

  return { smoke: buildSandboxBase({ language: "bash" }), stop };
}

describe(buildSandboxBase, () => {
  it.each([
    [{ diagnostic: "main.sh: line 3: unexpected failure" }, /syntax smoke .*unexpected failure/u],
    [{ helloError: "startup warning" }, /hello smoke .*startup warning/u],
  ] as const)("rejects a fork with %o and deletes it", async (setup, reason) => {
    const { smoke, stop } = verifyBashFork(setup);

    await expect(smoke).rejects.toThrow(reason);
    expect(stop).toHaveBeenCalledOnce();
  });

  it("accepts a fork that passes every check and deletes it", async () => {
    const { smoke, stop } = verifyBashFork({});

    await expect(smoke).resolves.toBeUndefined();
    expect(stop).toHaveBeenCalledOnce();
  });
});
