import { describe, expect, it } from "vitest";
import { toClaimSource } from "./blueprint-passages";

const PAGE = [
  "The exam has a compulsory paper and two optional papers.",
  "Choose your optional papers:",
  "• Geography",
  "• Music",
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
    expect(quote("• Music")).toStrictEqual(["• Music", "Choose your optional papers:"]);
  });

  it("cites a quote that isn't a list item as it is", () => {
    expect(quote("Compulsory paper: 40 questions.")).toStrictEqual([
      "Compulsory paper: 40 questions.",
    ]);
  });
});
