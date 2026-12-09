import { type ChildProcess } from "node:child_process";
import net from "node:net";

const CONSOLE_PORT_TIMEOUT_MS = 45_000;

export type EmulatorProcessHandle = Pick<ChildProcess, "off" | "once">;

export async function startConsolePortListener(): Promise<{
  close: () => void;
  port: number;
  waitForSerial: (emulatorProcess?: EmulatorProcessHandle) => Promise<string>;
}> {
  const server = net.createServer();

  let resolvePort: ((serial: string) => void) | undefined;
  let rejectPort: ((error: Error) => void) | undefined;

  const serialPromise = new Promise<string>((resolve, reject) => {
    resolvePort = resolve;
    rejectPort = reject;
  });

  server.on("connection", (socket) => {
    let buffer = "";

    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
    });

    socket.on("end", () => {
      server.close();
      const match = /\d+/u.exec(buffer.trim());

      if (match) {
        resolvePort?.(`emulator-${match[0]}`);
      } else {
        rejectPort?.(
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
    waitForSerial: (emulatorProcess) =>
      new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => {
          server.close();

          reject(
            new Error(
              `Timed out after ${CONSOLE_PORT_TIMEOUT_MS / 1000}s waiting for Android Emulator to report its console port.`,
            ),
          );
        }, CONSOLE_PORT_TIMEOUT_MS);

        function onExit(code: number | null, signal: NodeJS.Signals | null) {
          clearTimeout(timer);
          server.close();
          const detail = signal ? `signal ${signal}` : `status ${code ?? 1}`;
          reject(new Error(`Android Emulator exited with ${detail} before reporting its port.`));
        }

        function onError(error: Error) {
          clearTimeout(timer);
          server.close();
          reject(error);
        }

        emulatorProcess?.once("exit", onExit);
        emulatorProcess?.once("error", onError);

        serialPromise.then(
          (serial) => {
            clearTimeout(timer);
            emulatorProcess?.off("exit", onExit);
            emulatorProcess?.off("error", onError);
            resolve(serial);
          },
          (error: unknown) => {
            clearTimeout(timer);
            emulatorProcess?.off("exit", onExit);
            emulatorProcess?.off("error", onError);
            reject(error instanceof Error ? error : new Error(String(error)));
          },
        );
      }),
  };
}
