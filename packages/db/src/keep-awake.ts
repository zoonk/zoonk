import { AsyncLocalStorage } from "node:async_hooks";
import { waitUntil } from "@vercel/functions";
import { type Pool, type PoolClient } from "pg";

type RunInRequest = ReturnType<typeof AsyncLocalStorage.snapshot>;

/** What pg needs to close a connection once its idle time is over. */
const CLOSING_MS = 100;

/**
 * Keeps the server awake until its idle connections have closed, since its timers stop while it
 * sleeps. Vercel counts an answered request that's held open as one of about two a new server
 * takes, and `attachDatabasePool` holds one for as long as others work: the next press then waits
 * for another server to start. A request that has a connection keeps the server awake by itself, so
 * this holds one only when none has.
 */
export function keepAwakeUntilIdle(pool: Pool): void {
  const requests = new WeakMap<PoolClient, RunInRequest>();
  const connect = pool.connect.bind(pool);
  let taken = 0;
  let letGo: (() => void) | undefined;

  function connectInRequest(): Promise<PoolClient>;
  function connectInRequest(callback: Parameters<typeof connect>[0]): void;
  // A connection comes back from whatever last ran on its socket, so its request is only known here.
  function connectInRequest(callback?: Parameters<typeof connect>[0]) {
    const runInRequest = AsyncLocalStorage.snapshot();

    if (callback) {
      connect((error, client, release) => {
        if (client) {
          requests.set(client, runInRequest);
        }

        callback(error, client, release);
      });

      return;
    }

    return connect().then((client) => {
      requests.set(client, runInRequest);
      return client;
    });
  }

  pool.connect = connectInRequest;

  pool.on("acquire", () => {
    taken += 1;
    letGo?.();
  });

  pool.on("release", (_error, client) => {
    taken -= 1;

    if (taken > 0) {
      return;
    }

    const held = Promise.withResolvers<null>();
    letGo = () => held.resolve(null);

    const timer = setTimeout(letGo, (pool.options.idleTimeoutMillis ?? 0) + CLOSING_MS);
    void held.promise.then(() => clearTimeout(timer));

    requests.get(client)?.(() => {
      waitUntil(held.promise);
    });
  });
}
