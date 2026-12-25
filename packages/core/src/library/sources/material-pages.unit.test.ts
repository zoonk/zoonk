import { describe, expect, it } from "vitest";
import {
  findMaterialPage,
  formatMaterialOverview,
  selectMaterialPages,
  selectSourcePages,
  toMaterialPages,
} from "./material-pages";
import { PAGE_BREAK } from "./source-contract";
import { PPTX_CONTENT_TYPE } from "./source-limits";

const slides = {
  contentHash: "deck-hash",
  id: "deck",
  mimeType: PPTX_CONTENT_TYPE,
  text: ["Glicólise", "", "Fase de investimento: gasta 2 ATP", "Saldo: 2 ATP por glicose"].join(
    PAGE_BREAK,
  ),
  title: "Aula 5",
};

const notes = {
  contentHash: "notes-hash",
  id: "notes",
  mimeType: "text/plain",
  text: "Krebs cycle notes.\n\nEach acetyl-CoA gives 3 NADH.",
  title: "My notes",
};

describe(toMaterialPages, () => {
  it("numbers slides as the deck does, skips empty ones and keeps unpaged text as sections", () => {
    expect(toMaterialPages([slides, notes])).toStrictEqual([
      {
        page: 1,
        ref: "S1:1",
        sourceHash: "deck-hash",
        sourceId: "deck",
        text: "Glicólise",
        title: "Aula 5",
        unit: "slide",
      },
      {
        page: 3,
        ref: "S1:3",
        sourceHash: "deck-hash",
        sourceId: "deck",
        text: "Fase de investimento: gasta 2 ATP",
        title: "Aula 5",
        unit: "slide",
      },
      {
        page: 4,
        ref: "S1:4",
        sourceHash: "deck-hash",
        sourceId: "deck",
        text: "Saldo: 2 ATP por glicose",
        title: "Aula 5",
        unit: "slide",
      },
      {
        page: null,
        ref: "S2:1",
        sourceHash: "notes-hash",
        sourceId: "notes",
        text: "Krebs cycle notes.\n\nEach acetyl-CoA gives 3 NADH.",
        title: "My notes",
        unit: "section",
      },
    ]);
  });
});

describe("a text of tens of thousands of short paragraphs", () => {
  it("is split at the same places without holding the server", () => {
    const paragraphs = Array.from({ length: 30_000 }, (_, index) => `note${1000 + (index % 9000)}`);
    const text = paragraphs.join("\n\n");
    const pages = toMaterialPages([{ ...notes, text }]);

    expect(pages[0]?.text).toBe(paragraphs.slice(0, 201).join("\n\n"));
    expect(pages.map((page) => page.text).join("\n\n")).toBe(text);
  });

  it.each([
    { length: 1999, sections: 1 },
    { length: 2000, sections: 2 },
  ])("puts a paragraph after $length characters in section $sections", ({ length, sections }) => {
    const text = `${"a".repeat(length)}\n\nb`;

    expect(toMaterialPages([{ ...notes, text }])).toHaveLength(sections);
  });
});

describe(selectMaterialPages, () => {
  const pages = toMaterialPages([slides, notes]);

  it("finds the requested passage near the end of pasted notes without blank lines", () => {
    const text = `${"Each acetyl-CoA gives 3 NADH.\n".repeat(550)}Glycolysis produces pyruvate.`;

    const picked = selectMaterialPages({
      pages: toMaterialPages([{ ...notes, text }]),
      query: "Glycolysis",
    });

    expect(picked.map((page) => page.text).join("\n")).toContain("Glycolysis produces pyruvate.");
  });

  it("picks the pages that share the lesson's words, in their order, within the size", () => {
    const picked = selectMaterialPages({
      maxCharacters: 60,
      pages,
      query: "O saldo de ATP na fase de investimento",
    });

    expect(picked.map((page) => page.ref)).toStrictEqual(["S1:3", "S1:4"]);
  });

  it("falls back to the first pages when nothing matches", () => {
    const picked = selectMaterialPages({ maxCharacters: 20, pages, query: "zzzz" });

    expect(picked.map((page) => page.ref)).toStrictEqual(["S1:1"]);
  });
});

describe(selectSourcePages, () => {
  const pages = toMaterialPages([slides, notes]);

  it("picks only passages close enough to the lesson, even when the document is short", () => {
    const picked = selectSourcePages({
      maxCharacters: 1000,
      minShared: 2,
      pages,
      query: "O saldo de ATP por glicose",
    });

    expect(picked.map((page) => page.ref)).toStrictEqual(["S1:4"]);
  });
});

describe(formatMaterialOverview, () => {
  it("lists a long deck one line per page, within the size it's given", () => {
    const pages = toMaterialPages([slides]);

    expect(formatMaterialOverview({ maxCharacters: 100, pages })).toBe(
      [
        "[Aula 5, slide 1] Glicólise",
        "[Aula 5, slide 3] Fase de investimento: gasta 2 ATP",
        "[Aula 5, slide 4] Saldo: 2 ATP por glicose",
      ]
        .join("\n")
        .slice(0, 100),
    );
  });
});

describe(findMaterialPage, () => {
  it("finds a cited page and ignores references to pages it wasn't given", () => {
    const pages = toMaterialPages([slides]);

    expect(findMaterialPage({ pages, ref: " S1:3 " })?.page).toBe(3);
    expect(findMaterialPage({ pages, ref: "S1:9" })).toBeNull();
    expect(findMaterialPage({ pages, ref: null })).toBeNull();
  });
});
