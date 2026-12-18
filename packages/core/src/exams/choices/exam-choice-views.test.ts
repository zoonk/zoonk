import { FE_STRUCTURE } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { type ExamStructure, examStructureSchema } from "../../library/exams/blueprint-contract";
import reading from "./_test-utils/cgu-2026-structure.json";
import {
  BIOLOGY,
  CHEMISTRY,
  EXANI_STRUCTURE,
  MODULES,
  PREMED,
} from "./_test-utils/choice-blueprint";
import { listExamChoiceViews } from "./exam-choice-views";

const citation = { passage: "…", sourceId: "notice" };
const LANGUAGES = "Linguagens, Códigos e suas Tecnologias";
const FOREIGN = "Língua Estrangeira";

function subject(name: string, questions: number | null, extra: object = {}) {
  return { citation, name, questions, topics: [], weight: null, ...extra };
}

const enem: ExamStructure = {
  formats: [{ citation, description: "Cinco alternativas", kind: "multipleChoice", options: 5 }],
  mock: null,
  rules: [],
  subjects: [
    subject(LANGUAGES, 45),
    subject("Língua Inglesa", 5, { choiceGroup: FOREIGN, partOf: LANGUAGES, shortName: "Inglês" }),
    subject("Língua Espanhola", 5, { choiceGroup: FOREIGN, partOf: LANGUAGES }),
    subject("Matemática e suas Tecnologias", 45),
  ],
};

describe(listExamChoiceViews, () => {
  it("explains which saved language is no longer offered and asks only for its replacement", () => {
    expect(
      listExamChoiceViews({
        picks: {
          examChoices: [{ group: FOREIGN, subjects: ["Língua Francesa"] }],
          examSubjects: [],
        },
        structure: enem,
      }),
    ).toMatchObject([{ group: FOREIGN, subjects: [], unavailable: ["Língua Francesa"] }]);
  });

  it("shows each choice's options and the learner's pick, none while unpicked", () => {
    const [view] = listExamChoiceViews({
      picks: {
        examChoices: [{ group: FOREIGN, subjects: ["Língua Espanhola"] }],
        examSubjects: [],
      },
      structure: enem,
    });

    expect(view).toMatchObject({
      group: FOREIGN,
      leftOut: {
        examPoints: null,
        examQuestions: null,
        name: FOREIGN,
        points: null,
        questions: null,
      },
      options: [
        { name: "Língua Inglesa", shortName: "Inglês" },
        { name: "Língua Espanhola", shortName: null },
      ],
      subjects: ["Língua Espanhola"],
      take: 1,
    });

    expect(
      listExamChoiceViews({ picks: { examChoices: [], examSubjects: [] }, structure: enem })[0]
        ?.subjects,
    ).toStrictEqual([]);
  });

  it("marks a choice whose options are the whole exam as required, and one beside other subjects as not", () => {
    const picks = { examChoices: [], examSubjects: [] };

    expect(
      listExamChoiceViews({ picks, structure: FE_STRUCTURE }).map((view) => view.required),
    ).toStrictEqual([true]);

    expect(
      listExamChoiceViews({ picks, structure: enem }).map((view) => view.required),
    ).toStrictEqual([false]);
  });

  it("asks for as many modules as candidates take, and keeps fixed pairs together", () => {
    const exani = examStructureSchema.parse(EXANI_STRUCTURE);
    const unpicked = { examChoices: [], examSubjects: [] };

    const picked = {
      examChoices: [{ group: MODULES, subjects: [BIOLOGY, CHEMISTRY] }],
      examSubjects: [],
    };

    expect(listExamChoiceViews({ picks: unpicked, structure: exani })).toMatchObject([
      { group: MODULES, leftOut: { name: MODULES }, subjects: [], take: 2 },
    ]);

    expect(listExamChoiceViews({ picks: picked, structure: exani })[0]?.subjects).toStrictEqual([
      BIOLOGY,
      CHEMISTRY,
    ]);

    expect(
      listExamChoiceViews({ picks: unpicked, structure: exani })[0]?.options.flatMap((option) =>
        option.fixedPick ? [[option.name, option.fixedPick]] : [],
      ),
    ).toStrictEqual([
      [PREMED, [PREMED]],
      ["Ciencias experimentales", ["Ciencias experimentales", "Ciencias sociales"]],
      ["Ciencias sociales", ["Ciencias experimentales", "Ciencias sociales"]],
    ]);
  });

  it("keeps the test name for clients that still require leftOut", () => {
    const cgu = examStructureSchema.parse(reading);

    expect(
      listExamChoiceViews({ picks: { examChoices: [], examSubjects: [] }, structure: cgu })[0]
        ?.leftOut.name,
    ).toBe("Conhecimentos específicos (P3)");
  });
});
