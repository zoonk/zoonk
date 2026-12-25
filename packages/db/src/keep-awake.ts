import { AsyncLocalStorage } from "node:async_hooks";
import { waitUntil } from "@vercel/functions";
import { type Pool, type PoolClient } from "pg";

type InRequest = ReturnType<typeof AsyncLocalStorage.snapshot>;

/** pg closes a connection this long after its last query, and needs a moment to do it. */
const MARGIN_MS = 100;

/**
 * Keeps a server awake until its idle connections have closed, since a sleeping server's timers stop.
 * Vercel gives a server about two requests at a time and counts an answered one that's held open, so
 * nothing is held while any request has a connection: that request keeps the server awake itself.
 */
export function keepAwake(pool: Pool) {
  const requests = new WeakMap<PoolClient, InRequest>();
  let release: (() => void) | undefined;
  let out = 0;

  const connect = pool.connect.bind(pool) as (callback?: unknown) => unknown;

  // A connection is given back from whatever ran last on its socket, so its request is known only here.
  pool.connect = ((callback?: (error: unknown, client?: PoolClient, done?: unknown) => void) => {
    const request = AsyncLocalStorage.snapshot();

    if (callback) {
      return connect((error: unknown, client?: PoolClient, done?: unknown) => {
        if (client) requests.set(client, request);
        callback(error, client, done);
      });
    }

    return (connect() as Promise<PoolClient>).then((client) => {
      requests.set(client, request);
      return client;
    });
  }) as never;

  pool.on("acquire", () => {
    out += 1;
    release?.();
  });

  pool.on("release", (_error, client) => {
    out -= 1;
    const request = requests.get(client);
    if (out > 0 || !request) return;

    release?.();
    const held = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, (pool.options.idleTimeoutMillis ?? 0) + MARGIN_MS);
      release = () => {
        clearTimeout(timer);
        resolve();
      };
    });
    request(() => {
      waitUntil(held);
    });
  });
}
