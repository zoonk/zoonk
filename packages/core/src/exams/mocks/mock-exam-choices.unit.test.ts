import { describe, expect, it } from "vitest";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { type ExamChoice, toChosenStructure } from "../choices/exam-choices";
import { planOptionMock } from "./mock-option-plan";
import { listMockOptions } from "./mock-options";
import { type MockCandidate } from "./mock-plan";

const citation = { passage: "", sourceId: "notice" };
const LANGUAGES = "Languages, Codes and their Technologies";
const GROUP = "Foreign language";
const SPANISH: ExamChoice = { group: GROUP, subjects: ["Spanish"] };

function enemDay(optionQuestions: number | null): ExamStructure {
  const option = (name: string) => ({
    choiceGroup: GROUP,
    citation,
    name,
    partOf: LANGUAGES,
    questions: optionQuestions,
    topics: [],
    weight: null,
  });

  return {
    formats: [],
    mock: {
      adaptive: false,
      citations: [],
      order: null,
      scoring: { description: "", method: "raw" },
      sections: [
        { day: 1, kind: "objective", minutes: 30, name: "Languages and Humanities", questions: 10 },
      ],
      timeLimitMinutes: 30,
      totalQuestions: 10,
    },
    rules: [],
    subjects: [
      { citation, name: LANGUAGES, questions: 5, shortName: "Languages", topics: [], weight: null },
      option("English"),
      option("Spanish"),
      { citation, name: "Humanities", questions: 5, topics: [], weight: null },
    ],
  };
}

function bank(area: string, { count, skills }: { count: number; skills: number }) {
  return Array.from({ length: count }, (_, index): MockCandidate => ({
    answered: false,
    area,
    difficulty: null,
    itemFormat: "multipleChoice",
    itemId: `${area}#${index}`,
    skillId: `${area}-skill-${index % skills}`,
  }));
}

const CANDIDATES = [
  ...bank(LANGUAGES, { count: 12, skills: 4 }),
  ...bank("English", { count: 6, skills: 1 }),
  ...bank("Spanish", { count: 6, skills: 1 }),
  ...bank("Humanities", { count: 12, skills: 4 }),
];

function askedByArea({
  choices,
  structure,
}: {
  choices: readonly ExamChoice[];
  structure: ExamStructure;
}) {
  const chosen = toChosenStructure({
    picks: { examChoices: choices, examSubjects: [] },
    structure,
  });

  const [full] = listMockOptions({
    goalAreas: [LANGUAGES, "Spanish", "Humanities"],
    structure: chosen,
  });

  if (!full) {
    throw new Error("Expected the full mock");
  }

  const plan = planOptionMock({ candidates: CANDIDATES, option: full, structure: chosen });
  const asked = plan.sections.flatMap((section) => section.itemIds);

  return Object.fromEntries(
    [LANGUAGES, "English", "Spanish", "Humanities"].map((area) => [
      area,
      asked.filter((id) => id.startsWith(`${area}#`)).length,
    ]),
  );
}

describe("a mock of an exam with a choice of subject", () => {
  it("asks no option before the learner picks one: the subject it's part of keeps its count", () => {
    expect(askedByArea({ choices: [], structure: enemDay(1) })).toStrictEqual({
      English: 0,
      Humanities: 5,
      [LANGUAGES]: 5,
      Spanish: 0,
    });
  });

  it("gives an option the notice doesn't count its part of its subject by topics", () => {
    expect(askedByArea({ choices: [SPANISH], structure: enemDay(null) })).toStrictEqual({
      English: 0,
      Humanities: 5,
      [LANGUAGES]: 4,
      Spanish: 1,
    });
  });

  it("offers the option the learner picked inside its subject, never as a subject of its own", () => {
    const chosen = toChosenStructure({
      picks: { examChoices: [SPANISH], examSubjects: [] },
      structure: enemDay(1),
    });

    const options = listMockOptions({
      goalAreas: [LANGUAGES, "Spanish", "Humanities"],
      structure: chosen,
    });

    expect(options.find((option) => option.kind === "full")?.areas).toStrictEqual([
      LANGUAGES,
      "Humanities",
    ]);

    const subjects = options.filter((option) => option.kind === "area");

    expect(subjects.map((option) => [option.area, option.questions])).toStrictEqual([
      [LANGUAGES, 5],
      ["Humanities", 5],
    ]);

    const languages = subjects.find((option) => option.area === LANGUAGES);

    if (!languages) {
      throw new Error("Expected Languages' mock");
    }

    const plan = planOptionMock({ candidates: CANDIDATES, option: languages, structure: chosen });
    const asked = plan.sections.flatMap((section) => section.itemIds);

    expect(
      [LANGUAGES, "English", "Spanish", "Humanities"].map(
        (area) => asked.filter((id) => id.startsWith(`${area}#`)).length,
      ),
    ).toStrictEqual([4, 0, 1, 0]);
  });
});

describe("a mock of an exam whose general part changes by specialty", () => {
  const specialty = (name: string) => ({
    choiceGroup: "Especialidade",
    citation,
    name,
    questions: 40,
    topics: [],
    weight: null,
  });

  const tjpb: ExamStructure = {
    formats: [],
    mock: {
      ...enemDay(1).mock!,
      sections: [
        { day: 1, kind: "objective", minutes: 180, name: "Prova Objetiva", questions: 60 },
      ],
      timeLimitMinutes: 180,
      totalQuestions: 60,
    },
    rules: [],
    subjects: [
      { citation, name: "Português", questions: 10, topics: [], weight: null },
      { citation, name: "Ética", onlyFor: ["Judiciária"], questions: 10, topics: [], weight: null },
      {
        citation,
        name: "Lógica",
        onlyFor: ["Contabilidade"],
        questions: 10,
        topics: [],
        weight: null,
      },
      specialty("Judiciária"),
      specialty("Contabilidade"),
    ],
  };

  const candidates = ["Português", "Ética", "Lógica", "Judiciária", "Contabilidade"].flatMap(
    (area) => bank(area, { count: 65, skills: 5 }),
  );

  /** The essay sits in the same afternoon, and the notice names the sitting after both tests. */
  const sameSitting: ExamStructure = {
    ...tjpb,
    mock: {
      ...tjpb.mock!,
      sections: [
        {
          day: 1,
          kind: "objective",
          minutes: 300,
          name: "Prova Objetiva e Prova Discursiva",
          questions: 60,
        },
      ],
      timeLimitMinutes: 300,
    },
    subjects: [
      ...tjpb.subjects,
      {
        citation,
        group: "Prova Discursiva",
        name: "Prova Discursiva",
        questions: null,
        topics: [],
        weight: null,
      },
    ],
  };

  function seat(choices: readonly ExamChoice[], structure = tjpb) {
    const chosen = toChosenStructure({
      picks: { examChoices: choices, examSubjects: [] },
      structure,
    });

    const [full] = listMockOptions({
      goalAreas: chosen.subjects.map(({ name }) => name),
      structure: chosen,
    });

    if (!full) {
      throw new Error("Expected the full mock");
    }

    const plan = planOptionMock({ candidates, option: full, structure: chosen });
    return [full.questions, plan.sections.flatMap((section) => section.itemIds).length];
  }

  it("offers before the pick only what every candidate sits, so the mock can start", () => {
    expect(seat([])).toStrictEqual([10, 10]);
    expect(seat([{ group: "Especialidade", subjects: ["Contabilidade"] }])).toStrictEqual([60, 60]);
  });

  it("offers before the pick only what every candidate sits when the essay names the sitting", () => {
    expect(seat([], sameSitting)).toStrictEqual([10, 10]);
  });
});
