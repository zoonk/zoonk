import { describe, expect, it } from "vitest";
import { PAGE_BREAK } from "../../library/sources/source-contract";
import { PDF_CONTENT_TYPE } from "../../library/sources/source-limits";
import { formatReadingMaterial } from "./reading-material";

const note = {
  contentHash: "note-hash",
  id: "note",
  mimeType: "text/plain",
  text: "Cell cycle: interphase (G1, S, G2), then mitosis and cytokinesis.",
  title: "",
};

const textbook = {
  contentHash: "book-hash",
  id: "book",
  mimeType: PDF_CONTENT_TYPE,
  text: Array.from(
    { length: 40 },
    (_, page) => `Chapter ${page + 1}: ${"Photosynthesis in detail. ".repeat(30)}`,
  ).join(PAGE_BREAK),
  title: "Biology.pdf",
};

describe(formatReadingMaterial, () => {
  it("gives a long file only its share, so a short note beside it stays whole", () => {
    const material = formatReadingMaterial({ maxCharacters: 3000, sources: [note, textbook] });
    const [noteOverview, bookOverview] = material?.split("\n</page>\n") ?? [];

    expect(noteOverview).toBe(`<page ref="S1:1" of="">\n${note.text}`);
    expect(bookOverview?.length).toBeLessThanOrEqual(1500);
    expect(bookOverview).toMatch(/^\[Biology\.pdf, page 1\] Chapter 1: Photosynthesis/u);
    expect(bookOverview).toContain("[Biology.pdf, page 2] Chapter 2:");
  });
});
