import { type ChildProcess } from "node:child_process";
import net from "node:net";

const CONSOLE_PORT_TIMEOUT_MS = 45_000;

export type EmulatorProcessHandle = Pick<ChildProcess, "off" | "once">;

export async function startConsolePortListener(): Promise<{
  close: () => void;
  port: number;
  waitForSerial: (emulatorProcess: EmulatorProcessHandle, signal?: AbortSignal) => Promise<string>;
}> {
  const server = net.createServer();

  const reported = Promise.withResolvers<string>();

  server.on("connection", (socket) => {
    let buffer = "";

    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
    });

    socket.on("end", () => {
      server.close();
      const match = /\d+/u.exec(buffer.trim());

      if (match) {
        reported.resolve(`emulator-${match[0]}`);
      } else {
        reported.reject(
          new Error(`Unexpected console port report from Android Emulator: ${buffer.trim()}`),
        );
      }
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);

    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });

  const address = server.address();

  if (!address || typeof address === "string") {
    server.close();
    throw new Error("Could not bind a local TCP port for Android Emulator -report-console.");
  }

  return {
    close: () => {
      server.close();
    },
    port: address.port,
    waitForSerial: (emulatorProcess, signal) =>
      new Promise<string>((resolve, reject) => {
        if (signal?.aborted) {
          reject(new Error("Android Emulator launch was cancelled."));
          return;
        }

        const timer = setTimeout(() => {
          cleanup();

          reject(
            new Error(
              `Timed out after ${CONSOLE_PORT_TIMEOUT_MS / 1000}s waiting for Android Emulator to report its console port.`,
            ),
          );
        }, CONSOLE_PORT_TIMEOUT_MS);

        function cleanup() {
          clearTimeout(timer);
          emulatorProcess.off("exit", onExit);
          emulatorProcess.off("error", onError);
          signal?.removeEventListener("abort", onAbort);
        }

        function onAbort() {
          cleanup();
          reject(new Error("Android Emulator launch was cancelled."));
        }

        function onExit(code: number | null, exitSignal: NodeJS.Signals | null) {
          cleanup();
          const detail = exitSignal ? `signal ${exitSignal}` : `status ${code ?? 1}`;
          reject(new Error(`Android Emulator exited with ${detail} before reporting its port.`));
        }

        function onError(error: Error) {
          cleanup();
          reject(error);
        }

        emulatorProcess.once("exit", onExit);
        emulatorProcess.once("error", onError);
        signal?.addEventListener("abort", onAbort, { once: true });

        reported.promise.then(
          (serial) => {
            cleanup();
            resolve(serial);
          },
          (error: unknown) => {
            cleanup();
            reject(error instanceof Error ? error : new Error(String(error)));
          },
        );
      }),
  };
}
