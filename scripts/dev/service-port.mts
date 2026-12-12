import { randomInt } from "node:crypto";
import { createServer } from "node:net";
import { RouteConflictError, RouteStore, parsePort } from "portless";

/**
 * The app binds one loopback address (`localhost` is `::1` on macOS) and Portless dials both, so a
 * process the OS gives an ephemeral port (49152+, 32768+ on Linux) can take the other and get the
 * app's traffic. Stay below those ranges and apart from E2E's 41000–48999.
 */
const FIRST_PORT = 20_000;
const LAST_PORT = 29_999;
const PORT_ATTEMPTS = 50;
const ADDRESSES = ["127.0.0.1", "::1", "0.0.0.0", "::"];

function isFreeOn({ address, port }: { address: string; port: number }) {
  return new Promise<boolean>((resolve) => {
    const server = createServer();

    server.once("error", (error: NodeJS.ErrnoException) => {
      resolve(error.code === "EADDRNOTAVAIL" || error.code === "EAFNOSUPPORT");
    });

    server.listen(port, address, () => server.close(() => resolve(true)));
  });
}

async function isPortFree(port: number) {
  for (const address of ADDRESSES) {
    // oxlint-disable-next-line no-await-in-loop -- one address at a time, or the probes collide
    if (!(await isFreeOn({ address, port }))) {
      return false;
    }
  }

  return true;
}

/**
 * Until the app binds, another checkout can pick the same port. Use Portless's atomic route-name
 * claim in a store shared by both proxy modes, where the name identifies the port and the owner is
 * the service launcher.
 */
export async function claimServicePort({
  fixedPort,
  stateDirectory,
}: {
  fixedPort?: string;
  stateDirectory: string;
}): Promise<{ port: number; release: () => void }> {
  const desiredPort = fixedPort ? parsePort(fixedPort) : 0;

  if (desiredPort === null) {
    throw new Error(`Invalid PORTLESS_APP_PORT="${fixedPort}". Must be 1–65535.`);
  }

  const store = new RouteStore(stateDirectory);
  store.ensureDir();

  for (let attempt = 0; attempt < PORT_ATTEMPTS; attempt += 1) {
    const port = desiredPort || randomInt(FIRST_PORT, LAST_PORT + 1);

    // oxlint-disable-next-line no-await-in-loop -- a busy port moves on to the next attempt
    if (await isPortFree(port)) {
      const claim = `port-${port}`;

      try {
        // oxlint-disable-next-line no-await-in-loop -- a claimed port moves on to the next attempt
        await store.register({ hostnames: [claim], pid: process.pid, port });

        return { port, release: () => store.remove([claim], process.pid) };
      } catch (error) {
        if (!(error instanceof RouteConflictError)) {
          throw error;
        }
      }
    }

    if (desiredPort) {
      throw new Error(
        `Port ${desiredPort} is already in use or reserved by another Zoonk service.`,
      );
    }
  }

  throw new Error("Could not reserve a free port for the Zoonk service.");
}
