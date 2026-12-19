import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { describe, expect, it } from "vitest";
import { type ConfirmedReading, listConfirmedIds } from "./blueprint-confirmed";

type Subject = BlueprintExtraction["subjects"][number];

const GROUP = "Módulos de conocimientos disciplinares";

function option(name: string, questions: number): Subject {
  return {
    choiceGroup: GROUP,
    group: null,
    matrix: [],
    name,
    onlyFor: [],
    otherGroups: [],
    partOf: null,
    passages: [{ document: 1, passage: `• ${name}` }],
    questions,
    shortName: name,
    topicHeadings: [],
    topics: [],
    weight: null,
  };
}

const extraction = {
  choiceGroups: [{ fewest: null, fixedPicks: [], name: GROUP, passages: [], take: 2 }],
  subjects: [option("Química", 24), option("Premedicina", 24)],
} as unknown as BlueprintExtraction;

const confirmed: ConfirmedReading = {
  annexHashes: { annex: "annex-hash" },
  choiceGroups: [{ name: GROUP, take: 2 }],
  sourceHash: "notice-hash",
  subjects: [
    { choiceGroup: GROUP, name: "Química", questions: 24, weight: null },
    { choiceGroup: GROUP, name: "Premedicina", questions: 48, weight: null },
  ],
};

function documents(annexHash: string) {
  return [
    { contentHash: "notice-hash", sourceId: "notice", text: "" },
    { contentHash: annexHash, sourceId: "annex", text: "" },
  ];
}

describe(listConfirmedIds, () => {
  it("settles what the stored reading of the same documents holds, and only that", () => {
    expect(
      listConfirmedIds({ confirmed, documents: documents("annex-hash"), extraction }),
    ).toStrictEqual(
      new Set([
        "subjects.0",
        "subjects.0.questions",
        "subjects.0.choiceGroup",
        "subjects.1",
        "subjects.1.choiceGroup",
        "choiceGroups.0",
      ]),
    );
  });

  it("settles nothing once a document changed, since it may have dropped a module", () => {
    expect(
      listConfirmedIds({ confirmed, documents: documents("new-annex-hash"), extraction }),
    ).toStrictEqual(new Set());
  });
});
