import { describe, expect, it, vi } from "vitest";
import { cleanLensEntries } from "./compile-lens";

vi.mock("server-only", () => ({}));
vi.mock("./compile-lens.prompt.md", () => ({ default: "Compile the lens." }));

const SAYINGS = [
  { id: "a", text: "Let me try it first" },
  { id: "b", text: "For visuals, do mathematical visuals" },
  { id: "c", text: "Actually, explain first" },
];

describe(cleanLensEntries, () => {
  it("keeps catalog values from real sentences, and the later sentence's order", () => {
    const entries = cleanLensEntries({
      entries: [
        { facet: "order", sentenceId: "s1", stance: null, value: "tryFirst" },
        { facet: "form", sentenceId: "s2", stance: "lead", value: "diagram" },
        { facet: "form", sentenceId: "s2", stance: "lead", value: "**explorable**" },
        { facet: "form", sentenceId: "s2", stance: "lead", value: "hologram" },
        { facet: "form", sentenceId: "s2", stance: null, value: "table" },
        { facet: "world", sentenceId: "s9", stance: null, value: "football" },
        { facet: "order", sentenceId: "s3", stance: null, value: "explainFirst" },
        { facet: "order", sentenceId: "s2", stance: null, value: "slowly" },
      ],
      sayings: SAYINGS,
    });

    expect(entries).toStrictEqual([
      { facet: "form", sayingId: "b", stance: "lead", value: "diagram" },
      { facet: "form", sayingId: "b", stance: "lead", value: "explorable" },
      { facet: "order", sayingId: "c", value: "explainFirst" },
    ]);
  });

  it("keeps a short world and drops one that reads like a paragraph", () => {
    const entries = cleanLensEntries({
      entries: [
        { facet: "world", sentenceId: "s1", stance: null, value: "football" },
        { facet: "world", sentenceId: "s2", stance: null, value: "x".repeat(61) },
      ],
      sayings: SAYINGS,
    });

    expect(entries).toStrictEqual([{ facet: "world", sayingId: "a", value: "football" }]);
  });
});
