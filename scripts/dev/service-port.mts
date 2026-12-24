import { randomInt } from "node:crypto";
import { RouteConflictError, RouteStore, isPortFree, parsePort } from "portless";
import { getPortlessEnvironment, getServiceUrl } from "./config.mts";

/**
 * The app binds one loopback address (`localhost` is `::1` on macOS) and Portless dials both, so a
 * process the OS gives an ephemeral port (49152+, 32768+ on Linux) can take the other and get the
 * app's traffic. Stay below those ranges and apart from E2E's 41000–48999, free on every address.
 */
const FIRST_PORT = 20_000;
const LAST_PORT = 29_999;
const PORT_ATTEMPTS = 50;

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

/** The local port behind a running `pnpm dev` or `pnpm start` route. */
export function findServicePort(hostname: string): number | undefined {
  return new RouteStore(getPortlessEnvironment().PORTLESS_STATE_DIR)
    .loadRoutes()
    .find((route) => route.hostname === hostname)?.port;
}

/** Sites serves companies, not an address of its own, so it opens at the seeded one. */
const SEEDED_COMPANY = "marlowick";

/** The address to open a checkout's app at. Throws when Sites isn't running, since its port changes. */
export function getAppUrl({ app, checkout }: { app: string; checkout: string }): string {
  const url = getServiceUrl({ currentDirectory: checkout, serviceName: app });

  if (app !== "sites") {
    return url;
  }

  const port = findServicePort(new URL(url).hostname);

  if (!port) {
    throw new Error(`Sites isn't running from ${checkout}. Start it with pnpm start api sites.`);
  }

  return `http://${SEEDED_COMPANY}.localhost:${port}`;
}
