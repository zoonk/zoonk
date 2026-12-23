import { describe, expect, it } from "vitest";
import { companyLinkProblem } from "./company-links";

const UNSAFE = [
  "javascript",
  "JaVaScRiPt",
  "java\tscript",
  "java&#9;script",
  "java&Tab;script",
  "&#106;avascript",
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
      { set: { content: { text: `> [Read this](\n> <${address}>)` } } },
    ];

    expect(changes.filter((change) => companyLinkProblem(change) === null)).toStrictEqual([]);
  });

  it.each([
    String.raw`[Read this](javascript\:alert(1))`,
    "[Read this](<javascript: alert(1)>)",
    "<javascript:alert(1)>",
    "[Read this](https://bank.example@elsewhere.example)",
    "[Read this](<https://bank.example @elsewhere.example>)",
    "Go to https://bank.example&#64;elsewhere.example now",
    "[Our prices](/prices)",
    "[Our prices](www.example.com)",
    '<a/href="/prices">Our prices</a>',
    "<A\nHREF = /prices >Our prices</A>",
    `<a title="3 > 2" href='/prices'>Our prices</a>`,
    '<a title="a"href=/prices>Our prices</a>',
    'x <y and <a href="/prices">Our prices</a>',
    '<b title="<a href=/prices>">Our prices</b>',
    '<a href=/prices\u00A0y=">Our prices</a>',
    '<a title=\u00A0"x href=/prices>Our prices</a>',
    "<a href=\u00A0/prices>Our prices</a>",
    '<button formaction="/prices">Our prices</button>',
    '<svg><set attributeName="href" to="/a" href="/prices"/></svg>',
    '<math><mtext href="/prices">Our prices</mtext></math>',
  ])("refuses %j", (text) => {
    expect(companyLinkProblem({ set: { text } })).not.toBeNull();
  });

  it("lets a lesson link to a page, write to someone and teach code", () => {
    const text = [
      "Read [the guide](https://example.com/guide) or write to help@example.com.",
      "A link in HTML is `<a>`, and 3 < 5.",
      "When x < 5, set data = 3. When x<y, set data = 3.",
      "Then 5 > 3, src = 4 and `<b>data = 3</b>` is bold.",
      "If x<y, set background = red. Check y > 0.",
      'if (x<y) { background = "red" } else if (x>y) { background = "blue" }',
      '<a href="https://example.com/guide">The guide</a>',
      "Data: three late invoices. JavaScript: the language of the web.",
      "Our site starts with www.",
      "`handlers[key](event)`, `run[key](std::move(x))` and `std::vector<std::string>` are code.",
      "In Markdown, `[Prices](/prices)` links to a page.",
    ];

    expect(
      companyLinkProblem({ set: { content: { text }, website: "https://example.com" } }),
    ).toBeNull();
  });

  it.each([
    "Our site starts with www. ",
    "> - ",
    "[a](",
    "](<",
    "<a:",
    "](\t",
    "https:",
    "]: ",
    "https&colon;",
    String.raw`www\.`,
    "\\",
    "<a href=",
    "<a <b '",
    '<a data="',
  ])(
    "reads the largest request a server takes, made of %j, without holding the server up",
    (part) => {
      const long = `https:${part.repeat(900_000 / part.length)}`;
      const texts = [long, long, ...Array.from({ length: 1600 }, () => part.repeat(300))];

      const start = performance.now();
      companyLinkProblem({ create: { texts } });

      // About 50 ms; one step per pair of characters would take minutes.
      expect(performance.now() - start).toBeLessThan(2000);
    },
  );
});
