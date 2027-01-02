import { describe, expect, it } from "vitest";
import { toArticleHtml } from "./article-html";

describe(toArticleHtml, () => {
  it("keeps a page's own words and drops the menus every page repeats", () => {
    const html = `<html><body><nav>Shop Help Jobs</nav><main><header><h1>Fit a chain</h1></header>
      <p>Count the links.</p><aside class="note">Wear gloves.</aside><aside>Related</aside></main><footer>2026</footer></body></html>`;

    const article = toArticleHtml(html);

    expect(article).toContain("Fit a chain");
    expect(article).toContain("Count the links.");
    expect(article).toContain("Wear gloves.");

    expect(
      ["Shop Help", "Related", "2026"].filter((words) => article.includes(words)),
    ).toStrictEqual([]);
  });

  it("reads the whole body when nothing says where the words are", () => {
    expect(toArticleHtml("<header>Menu</header><div>Count the links.</div>")).toBe(
      "<!doctype html><html><body><body><div>Count the links.</div></body></body></html>",
    );
  });

  it("refuses a small page that asks for millions of elements", () => {
    const open = Array.from({ length: 2000 }, (_, index) => `<b i=${index}>`).join("");
    const html = `<main><p>${open}${"<p>x".repeat(4000)}`;

    expect(() => toArticleHtml(html)).toThrow("more elements than it says");
  });
});
