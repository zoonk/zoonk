import { AsyncLocalStorage } from "node:async_hooks";
import { waitUntil } from "@vercel/functions";
import { db, sql } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepAwakeUntilIdle } from "../../../db/src/keep-awake";
import { createDatabasePool } from "../../../db/src/pool";

const IDLE_MS = 25;
const WARM_MS = 2500;
const CLOSING_MS = 100;
const ACQUISITION_LIMIT_MS = 10_000;

/** As Vercel's runtime has them: each request keeps the server awake for as long as what it waits for. */
const requests = new AsyncLocalStorage<{ waitUntil: (held: Promise<unknown>) => void }>();

function openRequest() {
  let held = 0;

  const hold = async (work: Promise<unknown>) => {
    held += 1;
    await work;
    held -= 1;
  };

  const context = { waitUntil: (work: Promise<unknown>) => void hold(work) };

  return {
    isHeld: () => held > 0,
    run: async <T>(work: () => Promise<T>): Promise<T> => requests.run(context, work),
  };
}

/** Lets what a settled promise leads to happen. */
const settle = async () => vi.advanceTimersByTimeAsync(0);

describe(keepAwakeUntilIdle, () => {
  let pool: ReturnType<typeof createDatabasePool>;

  beforeEach(() => {
    vi.stubGlobal(Symbol.for("@vercel/request-context"), { get: () => requests.getStore() });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    pool = createDatabasePool(process.env.DATABASE_URL);
    keepAwakeUntilIdle(pool);
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    await pool.end();
  });

  it("holds the last request until every connection has closed, and none while one works", async () => {
    const [answered, working] = [openRequest(), openRequest()];
    const client = await working.run(async () => pool.connect());

    await answered.run(async () => pool.query("SELECT 1"));
    await settle();

    expect(answered.isHeld()).toBe(false);

    client.release();
    await vi.advanceTimersByTimeAsync(IDLE_MS);

    expect(pool.totalCount).toBe(0);
    expect(working.isHeld()).toBe(true);

    await vi.advanceTimersByTimeAsync(CLOSING_MS);

    expect(working.isHeld()).toBe(false);
  });

  it.each(["first", "second"] as const)(
    "holds whichever of two requests gives its connection back last: the %s",
    async (last) => {
      const both = { first: openRequest(), second: openRequest() };

      const clients = {
        first: await both.first.run(async () => pool.connect()),
        second: await both.second.run(async () => pool.connect()),
      };

      const earlier = last === "first" ? "second" : "first";
      clients[earlier].release();
      clients[last].release();
      await settle();

      expect(both[last].isHeld()).toBe(true);
      expect(both[earlier].isHeld()).toBe(false);
    },
  );

  it("holds after a connection broke while a request used it", async () => {
    const request = openRequest();

    await request.run(async () => {
      const client = await pool.connect();
      const { rows } = await client.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
      client.on("error", () => null);
      const broken = client.query("SELECT pg_sleep(30)").catch((error: unknown) => error);
      await pool.query("SELECT pg_terminate_backend($1)", [rows[0]?.pid]);

      await expect(broken).resolves.toBeInstanceOf(Error);

      client.release(true);
    });

    await settle();

    expect(request.isHeld()).toBe(true);

    await vi.advanceTimersByTimeAsync(IDLE_MS + CLOSING_MS);

    expect(pool.totalCount).toBe(0);
    expect(request.isHeld()).toBe(false);
  });

  it("holds after a request was refused a connection in time", async () => {
    const [refused, busy] = [openRequest(), openRequest()];

    const clients = await busy.run(async () =>
      Promise.all(Array.from({ length: pool.options.max }, async () => pool.connect())),
    );

    const refusal = refused.run(async () => pool.connect().catch((error: unknown) => error));
    await vi.advanceTimersByTimeAsync(ACQUISITION_LIMIT_MS);

    await expect(refusal).resolves.toBeInstanceOf(Error);

    clients.forEach((client) => client.release());
    await settle();

    expect(busy.isHeld()).toBe(true);
    expect(refused.isHeld()).toBe(false);
  });

  it("holds after a transaction rolled back", async () => {
    vi.useRealTimers();
    const request = openRequest();

    const rolledBack = request.run(async () =>
      db.transaction(async (tx) => {
        await tx.execute(sql`SELECT 1`);
        throw new Error("No room left");
      }),
    );

    await expect(rolledBack).rejects.toThrow("No room left");

    expect(request.isHeld()).toBe(true);
  });

  it("holds again for work a request does once its answer is out", async () => {
    const request = openRequest();
    await request.run(async () => pool.query("SELECT 1"));
    await vi.advanceTimersByTimeAsync(IDLE_MS);

    await request.run(async () => pool.query("SELECT 1"));
    await vi.advanceTimersByTimeAsync(IDLE_MS);

    expect(request.isHeld()).toBe(true);

    await vi.advanceTimersByTimeAsync(CLOSING_MS);

    expect(request.isHeld()).toBe(false);
  });

  it("holds a signed-in person's request for as long as their connection stays open", async () => {
    vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
    const request = openRequest();

    // Who is signed in is known only once the session's own read has given its connection back.
    await request.run(async () => {
      await pool.query("SELECT 1");
      pool.keepWarm();
    });

    await vi.advanceTimersByTimeAsync(WARM_MS - 1);

    expect(pool.totalCount).toBe(1);
    expect(request.isHeld()).toBe(true);

    await vi.advanceTimersByTimeAsync(CLOSING_MS + 1);

    expect(pool.totalCount).toBe(0);
    expect(request.isHeld()).toBe(false);
  });

  it("finds the request where Vercel's own package does", async () => {
    const request = openRequest();
    await request.run(async () => waitUntil(Promise.withResolvers().promise));

    expect(request.isHeld()).toBe(true);
  });

  it("leaves a request held through a query from outside any", async () => {
    const request = openRequest();
    await request.run(async () => pool.query("SELECT 1"));

    await pool.query("SELECT 1");
    await settle();

    expect(request.isHeld()).toBe(true);
  });
});
