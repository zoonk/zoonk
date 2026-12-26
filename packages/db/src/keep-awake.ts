import { type Pool, type PoolClient } from "pg";

type WaitUntil = (held: Promise<unknown>) => void;

/** What pg needs to close a connection once its idle time is over. */
const CLOSING_MS = 100;

/**
 * Where Vercel's runtime keeps the request that's running, and `@vercel/functions` finds it. That package's own
 * `waitUntil` does nothing outside a request and doesn't say so, and here the two mustn't be taken for each other.
 */
const REQUEST_CONTEXT = Symbol.for("@vercel/request-context");

type Runtime = { [REQUEST_CONTEXT]?: { get?: () => { waitUntil?: WaitUntil } | undefined } };

/** Undefined outside a request, and anywhere but on Vercel. */
function getWaitUntil(): WaitUntil | undefined {
  const runtime: Runtime & typeof globalThis = globalThis;
  const context = runtime[REQUEST_CONTEXT]?.get?.();
  return context?.waitUntil?.bind(context);
}

/**
 * Keeps the server awake until its idle connections have closed, since its timers stop while it
 * sleeps. Vercel counts an answered request that's held open as one of about two a new server
 * takes, and `attachDatabasePool` holds one for as long as others work: the next press then waits
 * for another server to start. A request that has a connection keeps the server awake by itself, so
 * this holds one only when none has. Work outside a request can't hold the server, and changes nothing.
 */
export function keepAwakeUntilIdle(pool: Pool): void {
  const working = new Map<PoolClient, WaitUntil>();
  const connect = pool.connect.bind(pool);
  let letGo: (() => void) | undefined;

  function take(client: PoolClient, waitUntil: WaitUntil | undefined) {
    if (waitUntil) {
      working.set(client, waitUntil);
      letGo?.();
    }
  }

  function connectInRequest(): Promise<PoolClient>;
  function connectInRequest(callback: Parameters<typeof connect>[0]): void;
  // A connection comes back from whatever last ran on its socket, so its request is only known here.
  function connectInRequest(callback?: Parameters<typeof connect>[0]) {
    const waitUntil = getWaitUntil();

    if (callback) {
      connect((error, client, release) => {
        if (client) {
          take(client, waitUntil);
        }

        callback(error, client, release);
      });

      return;
    }

    return connect().then((client) => {
      take(client, waitUntil);
      return client;
    });
  }

  pool.connect = connectInRequest;

  pool.on("release", (_error, client) => {
    const waitUntil = working.get(client);
    working.delete(client);

    if (!waitUntil || working.size > 0) {
      return;
    }

    const held = Promise.withResolvers<null>();
    letGo = () => held.resolve(null);

    const timer = setTimeout(letGo, (pool.options.idleTimeoutMillis ?? 0) + CLOSING_MS);
    void held.promise.then(() => clearTimeout(timer));
    waitUntil(held.promise);
  });
}
