import { waitForSleep } from "@workflow/vitest";
import { detectChangingFacts } from "@zoonk/ai/tasks/research/changing-facts";
import { generateSourceResearchPlan } from "@zoonk/ai/tasks/research/source-research-plan";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  brandFixture,
  productFixture,
  productReleaseFixture,
} from "@zoonk/testing/fixtures/products";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { getRun, start } from "workflow/api";
import { goalAwaitingCountry } from "./_test-utils/goal-awaiting-country";
import { researchWorkflow } from "./research-workflow";

vi.mock("undici", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetch: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/research/changing-facts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  detectChangingFacts: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/research/source-research-plan", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateSourceResearchPlan: vi.fn(),
}));

async function staleProduct() {
  const key = crypto.randomUUID().slice(0, 8);
  const brand = await brandFixture({ domain: `lumen-${key}.example`, name: `Lumen ${key}` });

  const page = await sourceFixture({
    extractedText: "Orbit Notes 5 shipped on October 21, 2025.",
    fetchedAt: new Date("2026-01-01T00:00:00Z"),
  });

  const product = await productFixture({
    name: "Orbit Notes",
    normalizedName: "orbitnotes",
    organizationId: brand.id,
    releasesHash: page.contentHash,
    releasesSourceId: page.id,
  });

  await productReleaseFixture({
    name: "Orbit Notes 5",
    productId: product.id,
    releasedAt: new Date("2025-10-21"),
  });

  return { brand, product };
}

/** A run that keeps the product's releases token, as one reading them does, until it's cancelled. */
async function holdReleases(productId: string) {
  const goal = await goalAwaitingCountry();

  const run = await start(researchWorkflow, [{ goalId: goal.id }], {
    hook: { token: `product:${productId}` },
  });

  await waitForSleep(run);
  return run;
}

describe("research on a product another run is reading", () => {
  it("ends once its turn comes, instead of waiting on the token it took itself", async () => {
    const [{ brand, product }, user] = await Promise.all([staleProduct(), userFixture()]);
    const goal = await goalFixture({ prompt: "learn Orbit Notes for my team", userId: user.id });

    vi.mocked(detectChangingFacts).mockResolvedValue("product");

    vi.mocked(generateSourceResearchPlan).mockResolvedValue(
      taskResult({
        country: "ZZ",
        language: "en",
        name: "Orbit Notes",
        officialDomains: [brand.domain ?? ""],
        product: { brand: brand.name, name: "Orbit Notes", release: null },
        queries: [],
        searchTerms: ["orbit notes"],
      }),
    );

    const holder = await holdReleases(product.id);
    const run = await start(researchWorkflow, [{ goalId: goal.id }]);
    const turn = await waitForSleep(run);

    await getRun(holder.runId).cancel();
    await run.wakeUp({ correlationIds: [turn] });

    await expect(run.returnValue).resolves.toMatchObject({ status: "ready" });
  });
});
