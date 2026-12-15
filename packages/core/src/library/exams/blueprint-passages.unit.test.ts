import { describe, expect, it } from "vitest";
import { toClaimSource } from "./blueprint-passages";

const PAGE = [
  "The exam has a compulsory paper and two optional papers.",
  "Choose your optional papers:",
  "• Geography",
  "• History",
  "Compulsory paper: 40 questions.",
].join("\n");

const DOCUMENTS = [{ sourceId: "notice", text: PAGE }];

function quote(passage: string) {
  return toClaimSource({
    documents: DOCUMENTS,
    passages: [{ document: 1, passage }],
  }).citations.map((citation) => citation.passage);
}

describe(toClaimSource, () => {
  it("cites a quoted list item with the line that introduces its list", () => {
    expect(quote("• History")).toStrictEqual(["• History", "Choose your optional papers:"]);
  });

  it("cites a list item the page lists twice as it is, since its list is unclear", () => {
    const text = `${PAGE}\nPapers withdrawn this year:\n• History`;

    expect(
      toClaimSource({
        documents: [{ sourceId: "notice", text }],
        passages: [{ document: 1, passage: "• History" }],
      }).citations.map((citation) => citation.passage),
    ).toStrictEqual(["• History"]);
  });

  it("omits missing documents and unmatched quotes from the evidence for a count", () => {
    const passage = "Compulsory paper: 40 questions.";

    expect(
      toClaimSource({
        documents: DOCUMENTS,
        passages: [
          { document: 2, passage },
          { document: 1, passage: "Compulsory paper: 50 questions." },
          { document: 1, passage },
        ],
      }),
    ).toStrictEqual({ citations: [{ passage, sourceId: "notice" }], found: true });
  });
});
