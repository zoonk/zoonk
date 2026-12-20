import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { readGatewayOptions } from "../_test-utils/gateway-options";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { findProductPages } from "./find-product-pages";
import type * as SearchTools from "./research-search-tools";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./find-product-pages.prompt.md", () => ({
  default:
    "Find the pages.\n{{#known}}\nOnly the release page.\n{{/known}}\n{{#release}}\nThe named release.\n{{/release}}\n{{#unreachable}}\nTry the maker's other sites.\n{{/unreachable}}\n",
}));

vi.mock("./research-search-tools", async (importOriginal) => ({
  ...(await importOriginal<typeof SearchTools>()),
  buildResearchSearchTools: vi.fn(() => ({})),
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const HINTS = { brand: "Lumen Works", name: "Orbit Notes", release: null };

describe(findProductPages, () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps only addresses on sites a search returned", async () => {
    vi.mocked(generateText).mockResolvedValue({
      ...createGenerateTextResult({
        brandUrl: "https://lumen.example/",
        docsUrl: "https://docs.orbit.example/",
        productUrl: "https://lumen.example/orbit",
        releaseUrl: null,
        releasesUrl: "https://invented.example/releases",
      }),
      sources: [{ url: "https://lumen.example/" }, { url: "https://docs.orbit.example/start" }],
    } as never);

    const { data } = await findProductPages({ hints: HINTS, officialDomains: ["lumen.example"] });

    expect(data).toMatchObject({
      brandUrl: "https://lumen.example/",
      docsUrl: "https://docs.orbit.example/",
      productUrl: "https://lumen.example/orbit",
      releaseUrl: null,
      releasesUrl: null,
    });
  });

  it.each([
    {
      expected: ["brandUrl", "productUrl", "docsUrl", "releasesUrl", "makerUrls"],
      params: { hints: HINTS },
      title: "a product's own pages when the learner named no release",
    },
    {
      expected: ["brandUrl", "productUrl", "docsUrl", "releasesUrl", "makerUrls", "releaseUrl"],
      params: { hints: { ...HINTS, release: "Orbit Notes 5" } },
      title: "a named release's page too",
    },
    {
      expected: ["releaseUrl"],
      params: {
        hints: { ...HINTS, release: "Orbit Notes 5" },
        knownWebsite: "https://lumen.example/orbit",
      },
      title: "only the release's page for a product the app already has",
    },
  ])("asks for $title", async ({ expected, params }) => {
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult({ releaseUrl: null }));

    await findProductPages({ ...params, officialDomains: ["lumen.example"] });

    const [options] = vi.mocked(generateText).mock.calls[0] ?? [];
    const format = await options?.output?.responseFormat;

    const schema = z
      .object({ properties: z.record(z.string(), z.unknown()) })
      .parse(format?.type === "json" ? format.schema : null);

    expect(Object.keys(schema.properties).toSorted()).toStrictEqual(expected.toSorted());
  });

  it("gives a search the hosts that refused and the pages that showed no text", async () => {
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult({ makerUrls: [] }));

    const { userPrompt } = await findProductPages({
      hints: HINTS,
      officialDomains: ["lumen.example"],
      unreachable: ["lumen.example", "https://help.lumen.example/orbit"],
    });

    expect(userPrompt).toContain("UNREACHABLE: lumen.example, https://help.lumen.example/orbit");
  });

  it("keeps the learner's product hints away from providers that train, even for shared research", async () => {
    let gatewayOptions: unknown;

    vi.mocked(generateText).mockImplementation(async () => {
      gatewayOptions = await readGatewayOptions();

      return createGenerateTextResult({
        brandUrl: null,
        docsUrl: null,
        productUrl: null,
        releaseUrl: null,
        releasesUrl: null,
      });
    });

    await findProductPages({
      analytics: { contentScope: "shared" },
      hints: { ...HINTS, name: "Aurora, our internal rollout" },
      officialDomains: [],
    });

    expect(gatewayOptions).toStrictEqual({ disallowPromptTraining: true });
  });
});
