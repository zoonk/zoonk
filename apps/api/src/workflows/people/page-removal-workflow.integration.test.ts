import { del } from "@vercel/blob";
import { waitForSleep } from "@workflow/vitest";
import { db, foundRow, tables } from "@zoonk/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { startPageRemoval } from "./page-removal-workflow";

vi.mock("@vercel/blob", async (original) => ({ ...(await original<object>()), del: vi.fn() }));

describe(startPageRemoval, () => {
  afterEach(() => vi.unstubAllGlobals());

  it("drops the resized copies only once nobody can read the deleted file", async () => {
    const sent: unknown[] = [];
    const { fetch } = globalThis;
    vi.stubEnv("APP_CACHE_SECRET", "secret");

    vi.stubGlobal(
      "fetch",
      vi.fn(async (...request: Parameters<typeof fetch>) => {
        const [url, init] = request;

        // The workflow's own requests go through.
        if (!(url instanceof URL) || url.pathname !== "/api/cache/tags") {
          return fetch(...request);
        }

        sent.push(await new Response(init?.body).json());
        return new Response(null);
      }),
    );

    const pictures = [`https://store.test/${crypto.randomUUID()}.webp`];
    const tags = [`person:${crypto.randomUUID()}`];

    const { id } = foundRow(
      await db.insert(tables.pageRemovals).values({ pictures, tags }).returning(),
    );

    const run = getRun(await startPageRemoval(id));
    const sleepId = await waitForSleep(run);

    expect(del).toHaveBeenCalledExactlyOnceWith(pictures);
    expect(sent).toStrictEqual([{ tags }]);

    await run.wakeUp({ correlationIds: [sleepId] });
    await run.returnValue;

    expect(sent).toStrictEqual([{ tags }, { pictures, tags }]);
    await expect(db.query.pageRemovals.findFirst({ where: { id } })).resolves.toBeUndefined();
  });
});
