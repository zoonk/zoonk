import { readProductPages } from "@zoonk/ai/tasks/research/read-product-pages";
import { storeWebSource } from "@zoonk/core/library/sources/web-sources";
import { db, foundRow } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { brandFixture, productFixture } from "@zoonk/testing/fixtures/products";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { NoObjectGeneratedError } from "ai";
import { Response as PageResponse, fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { freshnessWorkflow } from "./freshness-workflow";

vi.mock("undici", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetch: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/research/read-product-pages", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readProductPages: vi.fn(),
}));

function servePage(text: string) {
  vi.mocked(fetch).mockImplementation(
    async () => new PageResponse(text, { headers: { "content-type": "text/plain" } }),
  );
}

describe("releases page durability", () => {
  it("records a releases page the model can't read after its retries, so the next check skips it", async () => {
    servePage("Test Product 1 was released on January 10, 2025.");

    const page = await storeWebSource({
      kind: "official",
      language: "en",
      publisher: null,
      title: "Releases",
      topic: "product",
      url: `https://product.example/${crypto.randomUUID()}/releases`,
    });

    const brand = await brandFixture();

    const product = await productFixture({
      organizationId: brand.id,
      releasesHash: page.contentHash,
      releasesSourceId: page.id,
    });

    const user = await userFixture();
    await goalFixture({ productId: product.id, userId: user.id });

    servePage("Test Product 2 is out.");

    vi.mocked(readProductPages).mockRejectedValue(
      new NoObjectGeneratedError({
        finishReason: "content-filter",
        message: "No object generated: could not parse the response.",
        response: {} as never,
        text: "I can't help with that page.",
        usage: {} as never,
      }),
    );

    const run = await start(freshnessWorkflow, [{ kind: "source", sourceId: page.id }]);

    await expect(run.returnValue).resolves.toMatchObject({ status: "checked" });

    const unreadable = foundRow(await db.query.sources.findFirst({ where: { id: page.id } }));

    await expect(
      db.query.products.findFirst({ where: { id: product.id } }).then(foundRow),
    ).resolves.toMatchObject({ unreadableReleasesHash: unreadable.contentHash });

    expect(readProductPages).toHaveBeenCalledTimes(4);
  });
});
