import { Response as PageResponse, fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { readLawPage } from "./read-law-page";

const url = "https://www.legislation.gov.uk/ukpga/2010/15/contents";

function answer(body: string, init: { headers?: Record<string, string>; status?: number } = {}) {
  vi.mocked(fetch).mockResolvedValue(
    new PageResponse(body, {
      ...init,
      headers: { "content-type": "text/html; charset=UTF-8", ...init.headers },
    }),
  );
}

const LAW = "An employer must take reasonable steps to prevent sexual harassment of employees. ";

describe(readLawPage, () => {
  it("reads nothing from a site that wants a person, whatever stands in the page's place", async () => {
    // Recorded from legislation.gov.uk on December 24, 2026.
    answer("", { headers: { "x-amzn-waf-action": "challenge" }, status: 202 });

    await expect(readLawPage(url)).resolves.toBeNull();

    answer(
      `<main><h1>Checking your browser</h1><p>JavaScript is disabled. In order to continue, we need to verify that you're not a robot. This requires JavaScript. Enable JavaScript and then reload the page.</p></main>`,
    );

    await expect(readLawPage(url)).resolves.toBeNull();
  });

  it("says which file a page links to, so a newer one is a change", async () => {
    answer(
      `<main><h1>Model policy</h1><p>${LAW.repeat(4)}</p><p><a href="/files/2026-12/policy.pdf?v=2">Model policy</a></p></main>`,
    );

    await expect(readLawPage(url)).resolves.toMatch(/\n\S*\/files\/2026-12\/policy\.pdf$/u);
  });

  it("reads a law, one that speaks of robots included", async () => {
    answer(`<main><p>${LAW.repeat(50)}</p><p>A captcha isn't a signature.</p></main>`);

    await expect(readLawPage(url)).resolves.toContain("reasonable steps");
  });
});
