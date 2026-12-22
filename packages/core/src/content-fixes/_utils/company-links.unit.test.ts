import { describe, expect, it } from "vitest";
import { companyLinkProblem } from "./company-links";

const UNSAFE = [
  "javascript",
  "JaVaScRiPt",
  "java\tscript",
  "java&#9;script",
  "data",
  "vbscript",
].map((scheme) => `${scheme}:alert(1)`);

describe(companyLinkProblem, () => {
  it.each(UNSAFE)("refuses %j wherever someone could click it", (address) => {
    const changes = [
      { set: { website: address } },
      { set: { someNewUrl: address } },
      { create: { chapters: [{ lessons: [{ description: `Read [this](<${address}>)` }] }] } },
      { set: { content: { text: `Read [this][1].\n\n[1]: <${address}>` } } },
      { set: { content: { text: `<a href="${address}">Read this</a>` } } },
      { set: { content: { text: `<a href='${address}'>Read this</a>` } } },
    ];

    expect(changes.filter((change) => companyLinkProblem(change) === null)).toStrictEqual([]);
  });

  it("lets a lesson link to a page, write to someone and teach code", () => {
    const text = [
      "Read [the guide](https://example.com/guide) or write to help@example.com.",
      "A link in HTML is `<a>`, and 3 < 5.",
      "Data: three late invoices. JavaScript: the language of the web.",
    ];

    expect(
      companyLinkProblem({ set: { content: { text }, website: "https://example.com" } }),
    ).toBeNull();
  });
});
