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

const NOTICE = "Elige dos módulos de 24 preguntas cada uno:\n• Química\n• Premedicina";

function documents(annexHash: string) {
  return [
    { contentHash: "notice-hash", sourceId: "notice", text: NOTICE },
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

  it("settles the same once the stored reading's other job's notice is left out", () => {
    const own = documents("annex-hash");
    const mixed = { ...confirmed, annexHashes: { annex: "annex-hash", otherJob: "other-hash" } };

    expect(listConfirmedIds({ confirmed: mixed, documents: own, extraction })).toStrictEqual(
      listConfirmedIds({ confirmed, documents: own, extraction }),
    );

    const added = [...own, { contentHash: "new-hash", sourceId: "new", text: "" }];

    expect(listConfirmedIds({ confirmed, documents: added, extraction })).toStrictEqual(new Set());
  });

  it("settles nothing once a document changed or the stored reading didn't record its annexes", () => {
    const same = documents("annex-hash");

    expect(
      listConfirmedIds({ confirmed, documents: documents("new-annex-hash"), extraction }),
    ).toStrictEqual(new Set());

    expect(
      listConfirmedIds({
        confirmed: { ...confirmed, annexHashes: undefined },
        documents: same,
        extraction,
      }),
    ).toStrictEqual(new Set());
  });

  it("settles a written task read on the stored one's subjects, never on others", () => {
    const essay = { ...confirmed, taskSubjects: [["Química", "Premedicina"]] };

    const read = (subjects: string[]) =>
      listConfirmedIds({
        confirmed: essay,
        documents: documents("annex-hash"),
        extraction: {
          ...extraction,
          mock: { sections: [{ tasks: [{ subjects }] }] },
        } as unknown as BlueprintExtraction,
      });

    expect(read([GROUP])).toContain("mock.sections.0.tasks.0.subjects");
    expect(read(["Química"])).not.toContain("mock.sections.0.tasks.0.subjects");
  });

  it("checks again a module now read as compulsory, as a choice of one, or quoted from nowhere", () => {
    const [quimica, premedicina] = extraction.subjects;
    const same = documents("annex-hash");

    const read = (subjects: Subject[], choiceGroups = extraction.choiceGroups) =>
      listConfirmedIds({
        confirmed,
        documents: same,
        extraction: { ...extraction, choiceGroups, subjects },
      });

    expect(read([{ ...quimica!, choiceGroup: null }, premedicina!])).not.toContain("subjects.0");
    expect(read([quimica!, premedicina!], [])).toStrictEqual(new Set());

    const unquoted = { ...quimica!, passages: [{ document: 1, passage: "Química y Física" }] };

    expect(read([unquoted, premedicina!])).not.toContain("subjects.0");
  });
});
