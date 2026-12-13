import { describe, expect, it } from "vitest";
import { CACD_SHARED, cacdStructure } from "../../library/exams/_test-utils/cacd-structure";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { subjectLabels } from "../_utils/subject-labels";
import { getExamFormat } from "../view/_utils/exam-format";
import { CGU_WRITTEN_GRADING } from "./_test-utils/cgu-written";
import { satBank, satStructure } from "./_test-utils/sat-structure";
import { getMockFormatMix } from "./mock-format-mix";
import { planOptionMock } from "./mock-option-plan";
import { getSubjectShares, listMockOptions, nameOptionAreas } from "./mock-options";
import { type MockCandidate, countPlannedQuestions } from "./mock-plan";
import { getMockQuestionsShortfall } from "./mock-shortfall";

const CITATION = { passage: "From the notice.", sourceId: "source" };

function subject(name: string, questions: number | null, shortName: string | null = null) {
  return { citation: CITATION, name, questions, shortName, topics: [], weight: null };
}

const TWO_DAYS: ExamStructure = {
  formats: [],
  mock: {
    adaptive: false,
    citations: [],
    order: null,
    scoring: { description: "", method: "itemResponseTheory" },
    sections: [
      {
        day: 1,
        kind: "objective",
        minutes: 330,
        name: "Linguagens, Ciências Humanas e redação",
        questions: 90,
      },
      { day: 1, kind: "written", minutes: null, name: "Redação", questions: null },
      {
        day: 2,
        kind: "objective",
        minutes: 300,
        name: "Ciências da Natureza e Matemática",
        questions: 90,
      },
    ],
    timeLimitMinutes: null,
    totalQuestions: 180,
  },
  rules: [],
  subjects: [
    subject("Linguagens, Códigos e suas Tecnologias", 45, "Linguagens"),
    subject("Ciências Humanas e suas Tecnologias", 45, "Ciências Humanas"),
    subject("Ciências da Natureza e suas Tecnologias", 45, "Ciências da Natureza"),
    subject("Matemática e suas Tecnologias", 45, "Matemática"),
    subject("Redação", null),
  ],
};

const GOAL_AREAS = ["Linguagens", "Ciências Humanas", "Ciências da Natureza", "Matemática"];

const OAB: ExamStructure = {
  formats: [],
  mock: {
    adaptive: false,
    citations: [],
    order: null,
    scoring: { description: "", method: "raw" },
    sections: [
      { day: null, kind: "objective", minutes: 300, name: "Prova objetiva", questions: 80 },
    ],
    timeLimitMinutes: 300,
    totalQuestions: 80,
  },
  rules: [],
  subjects: [
    subject("Direito Civil", null),
    subject("Direito Processual Civil", null, "Processo Civil"),
    subject("Direito da Criança e do Adolescente", null),
    subject(
      "Estatuto da Advocacia e da OAB, seu Regulamento Geral e Código de Ética e Disciplina da OAB",
      null,
      "Ética Profissional",
    ),
  ],
};

const OAB_AREAS = [
  "Direito Civil",
  "Direito Processual Civil",
  "Estatuto da Criança e do Adolescente",
  "Ética Profissional",
];

function candidates(area: string, count: number): MockCandidate[] {
  return Array.from({ length: count }, (_, index) => ({
    answered: false,
    area,
    difficulty: null,
    itemFormat: "multipleChoice",
    itemId: `${area}-${index}`,
    skillId: `${area}-skill-${index % 3}`,
  }));
}

describe(listMockOptions, () => {
  it("uses the same ENEM names on both days and in the chooser without changing the subject sent to start a mock", () => {
    const structure = {
      ...TWO_DAYS,
      mock: TWO_DAYS.mock && {
        ...TWO_DAYS.mock,
        sections: TWO_DAYS.mock.sections.map((section) =>
          section.kind === "written"
            ? { ...section, minutes: 330, name: "Linguagens, Ciências Humanas e redação" }
            : section,
        ),
      },
      subjects: TWO_DAYS.subjects.map((entry) => ({ ...entry, shortName: null })),
    };

    const nameOf = subjectLabels({ areas: GOAL_AREAS, subjects: structure.subjects });

    const options = nameOptionAreas({
      nameOf,
      options: listMockOptions({ goalAreas: GOAL_AREAS, structure }),
      structure,
    });

    expect(options.find((option) => option.kind === "written")).toMatchObject({
      sections: [{ name: "Redação" }],
      written: ["Redação"],
    });

    expect(options.find((option) => option.day === 1 && option.questions === 90)).toMatchObject({
      areas: ["Linguagens", "Ciências Humanas"],
      written: ["Redação"],
    });

    expect(options.find((option) => option.kind === "area")).toMatchObject({
      area: "Linguagens, Códigos e suas Tecnologias",
      areas: ["Linguagens"],
    });

    expect(getExamFormat({ days: [], nameOf, structure })).toMatchObject([
      {
        minutes: 330,
        parts: [
          { name: "Linguagens · Ciências Humanas", questions: 90 },
          { name: "Redação", written: true },
        ],
      },
      { minutes: 300, parts: [{ name: "Ciências da Natureza · Matemática", questions: 90 }] },
    ]);
  });

  it("offers each exam day in full and each objective subject", () => {
    const options = listMockOptions({ goalAreas: GOAL_AREAS, structure: TWO_DAYS });

    expect(
      options.map(({ area, day, kind, minutes, questions }) => ({
        area,
        day,
        kind,
        minutes,
        questions,
      })),
    ).toStrictEqual([
      { area: null, day: 1, kind: "full", minutes: 330, questions: 90 },
      { area: null, day: 1, kind: "written", minutes: 60, questions: 0 },
      { area: null, day: 2, kind: "full", minutes: 300, questions: 90 },
      {
        area: "Linguagens, Códigos e suas Tecnologias",
        day: null,
        kind: "area",
        minutes: 165,
        questions: 45,
      },
      {
        area: "Ciências Humanas e suas Tecnologias",
        day: null,
        kind: "area",
        minutes: 165,
        questions: 45,
      },
      {
        area: "Ciências da Natureza e suas Tecnologias",
        day: null,
        kind: "area",
        minutes: 150,
        questions: 45,
      },
      {
        area: "Matemática e suas Tecnologias",
        day: null,
        kind: "area",
        minutes: 150,
        questions: 45,
      },
    ]);
  });

  it("places each subject on the day whose section names part of its official name", () => {
    const official = {
      ...TWO_DAYS,
      subjects: TWO_DAYS.subjects.map((entry) => ({ ...entry, shortName: null })),
    };

    const options = listMockOptions({
      goalAreas: official.subjects.map((entry) => entry.name),
      structure: official,
    });

    const [first, second] = options.filter((option) => option.kind === "full");

    expect(first?.areas).toStrictEqual([
      "Linguagens, Códigos e suas Tecnologias",
      "Ciências Humanas e suas Tecnologias",
    ]);

    expect(second?.areas).toStrictEqual([
      "Ciências da Natureza e suas Tecnologias",
      "Matemática e suas Tecnologias",
    ]);

    expect(
      options.filter((option) => option.kind === "area").map((option) => option.minutes),
    ).toStrictEqual([165, 165, 150, 150]);
  });

  it("includes the written part in the full mock from the notice", () => {
    const [first, second] = listMockOptions({ goalAreas: GOAL_AREAS, structure: TWO_DAYS }).filter(
      (option) => option.kind !== "written",
    );

    expect(first).toMatchObject({ minutes: 330, objectiveOnly: false, written: ["Redação"] });

    expect(first?.sections?.find(({ kind }) => kind === "written")).toMatchObject({
      questions: null,
      tasks: [],
    });

    expect(second).toMatchObject({ objectiveOnly: false, written: [] });
  });

  it("estimates a day of questions by learners' pace and a day with its essay by its time limit", () => {
    const options = listMockOptions({ goalAreas: GOAL_AREAS, pace: 2, structure: TWO_DAYS });

    const days = options
      .filter((option) => option.kind === "full")
      .map(({ day, estimatedMinutes, minutes }) => ({ day, estimatedMinutes, minutes }));

    expect(days).toStrictEqual([
      { day: 1, estimatedMinutes: 330, minutes: 330 },
      { day: 2, estimatedMinutes: 180, minutes: 300 },
    ]);
  });

  it("offers a day that is all written from the notice", () => {
    const writtenOnly: ExamStructure = {
      ...OAB,
      mock: OAB.mock && {
        ...OAB.mock,
        sections: [
          {
            day: null,
            kind: "written",
            minutes: 300,
            name: "Prova prático-profissional",
            questions: null,
            tasks: [
              { count: 1, description: "peça profissional" },
              { count: 4, description: "questões discursivas" },
            ],
          },
        ],
        totalQuestions: null,
      },
      subjects: [subject("Direito Civil", null)],
    };

    expect(listMockOptions({ goalAreas: ["Direito Civil"], structure: writtenOnly })).toMatchObject(
      [
        {
          areas: [],
          kind: "full",
          minutes: 300,
          objectiveOnly: false,
          questions: 0,
          sections: [
            {
              tasks: [
                { count: 1, description: "peça profissional" },
                { count: 4, description: "questões discursivas" },
              ],
            },
          ],
          written: ["Prova prático-profissional"],
        },
      ],
    );
  });

  it("leaves out the subjects the plan doesn't study", () => {
    const options = listMockOptions({
      goalAreas: ["Matemática", "Linguagens"],
      structure: { ...TWO_DAYS, subjects: [...TWO_DAYS.subjects, subject("Linguagens extra", 3)] },
    });

    expect(
      options.filter((option) => option.kind === "area").map((option) => option.areas),
    ).toStrictEqual([
      ["Linguagens, Códigos e suas Tecnologias"],
      ["Matemática e suas Tecnologias"],
    ]);
  });

  it("offers every subject the plan studies, whatever name the plan gives it", () => {
    const options = listMockOptions({ goalAreas: OAB_AREAS, structure: OAB });

    expect(
      options.filter((option) => option.kind === "area").map((option) => option.areas),
    ).toStrictEqual([
      ["Direito Civil"],
      ["Direito Processual Civil"],
      ["Direito da Criança e do Adolescente"],
      [
        "Estatuto da Advocacia e da OAB, seu Regulamento Geral e Código de Ética e Disciplina da OAB",
      ],
    ]);
  });

  it("sizes a subject's mock at its even share of the exam when nothing counts the subjects", () => {
    const options = listMockOptions({ goalAreas: OAB_AREAS, structure: OAB });

    expect(
      options.filter((option) => option.kind === "area").map((option) => option.questions),
    ).toStrictEqual([20, 20, 20, 20]);

    const short = { ...OAB, mock: OAB.mock && { ...OAB.mock, sections: [], totalQuestions: 40 } };
    const fewer = listMockOptions({ goalAreas: OAB_AREAS, structure: short });

    expect(fewer.find((option) => option.kind === "area")?.questions).toBe(10);
  });

  it("offers a subject the exam asks little of, at the fewest questions a subject's mock asks", () => {
    const counted: ExamStructure = {
      ...OAB,
      pastQuestions: {
        checkedAt: "2026-10-09T00:00:00.000Z",
        edition: null,
        source: { title: null, url: "https://example.com/oab" },
        subjects: [
          { name: "Direito Civil", questions: 6 },
          { name: "Direito Processual Civil", questions: 6 },
          { name: "Direito da Criança e do Adolescente", questions: 2 },
          { name: OAB.subjects[3]?.name ?? "", questions: 8 },
        ],
      },
    };

    const options = listMockOptions({ goalAreas: OAB_AREAS, structure: counted });

    expect(
      options
        .filter((option) => option.kind === "area")
        .map(({ areas, questions }) => ({ areas, questions })),
    ).toStrictEqual([
      { areas: [OAB.subjects[3]?.name], questions: 8 },
      { areas: ["Direito Civil"], questions: 6 },
      { areas: ["Direito Processual Civil"], questions: 6 },
      { areas: ["Direito da Criança e do Adolescente"], questions: 5 },
    ]);
  });
});

describe("an exam with listening and speaking papers", () => {
  const ielts: ExamStructure = {
    formats: [],
    mock: {
      adaptive: false,
      citations: [],
      order: null,
      scoring: { description: "", method: "other" },
      sections: [
        {
          day: null,
          kind: "listening",
          minutes: 30,
          name: "Listening",
          questions: null,
          tasks: [],
        },
        { day: null, kind: "objective", minutes: 60, name: "Reading", questions: null, tasks: [] },
        { day: null, kind: "written", minutes: 60, name: "Writing", questions: null, tasks: [] },
        {
          day: null,
          kind: "speaking",
          minutes: null,
          name: "Speaking",
          questions: null,
          tasks: [],
        },
      ],
      timeLimitMinutes: 165,
      totalQuestions: null,
    },
    rules: [],
    subjects: ["Listening", "Reading", "Writing", "Speaking"].map((name) => subject(name, null)),
  };

  const goalAreas = ["Listening", "Reading", "Writing", "Speaking"];

  it("offers no subject mock of written questions for a listening or a speaking paper", () => {
    const options = listMockOptions({ goalAreas, structure: ielts });

    expect(options.filter((option) => option.kind === "area")).toStrictEqual([]);
  });

  it("sizes each paper as the mock sits it: a listening section by its recordings, each on the notice's time", () => {
    const [full] = listMockOptions({
      goalAreas,
      listening: new Set(["Listening"]),
      structure: ielts,
    });

    expect(full).toMatchObject({ kind: "full", minutes: 150, questions: 51 });
  });

  it("names the papers a mock covers when it leaves one out that isn't a written part", () => {
    const full = listMockOptions({
      goalAreas,
      listening: new Set(["Listening"]),
      structure: ielts,
    }).find((option) => option.kind !== "written");

    expect(full?.covers).toStrictEqual(["Listening", "Reading", "Writing"]);

    const [unvoiced] = listMockOptions({ goalAreas, structure: ielts });

    expect(unvoiced?.covers).toStrictEqual(["Reading", "Writing"]);
  });

  it("counts an objective-only mock's questions from the whole notice, its recordings' questions left out", () => {
    const writtenApart: ExamStructure = {
      ...ielts,
      mock: ielts.mock && {
        ...ielts.mock,
        sections: [
          {
            day: null,
            kind: "listening",
            minutes: 30,
            name: "Listening",
            questions: 10,
            session: "Morning",
            tasks: [],
          },
          {
            day: null,
            kind: "objective",
            minutes: 60,
            name: "Reading",
            questions: null,
            session: "Morning",
            tasks: [],
          },
          {
            day: null,
            kind: "written",
            minutes: 60,
            name: "Writing",
            questions: null,
            session: "Afternoon",
            tasks: [
              {
                count: 1,
                description: "An essay",
                grading: CGU_WRITTEN_GRADING,
                key: "essay",
                lines: 30,
                points: 100,
              },
            ],
          },
        ],
        totalQuestions: 50,
      },
    };

    const options = listMockOptions({ goalAreas, structure: writtenApart });

    const objective = options.find((option) => option.kind === "objective");

    if (!objective) {
      throw new Error("Expected the objective test");
    }

    expect(objective.questions).toBe(40);

    const plan = planOptionMock({
      candidates: candidates("Reading", 50),
      option: objective,
      structure: writtenApart,
    });

    expect(plan.sections).toMatchObject([{ minutes: 60, questions: 40 }]);
    expect(plan.sections[0]?.itemIds).toHaveLength(40);
  });
});

describe(planOptionMock, () => {
  it("asks each subject as its own block, in the notice's order and evenly, when the notice gives no counts", () => {
    const subjects = ["Língua Portuguesa", "Direito Constitucional", "Processo Legislativo"];

    const camara: ExamStructure = {
      ...OAB,
      mock: OAB.mock && {
        ...OAB.mock,
        sections: [
          { day: null, kind: "objective", minutes: 300, name: "Provas objetivas", questions: 30 },
        ],
        timeLimitMinutes: 300,
        totalQuestions: 30,
      },
      subjects: subjects.map((name) => subject(name, null)),
    };

    const bank = subjects.flatMap((name) =>
      Array.from({ length: 20 }, (_, index) => ({
        answered: false,
        area: name,
        difficulty: null,
        itemFormat: "multipleChoice" as const,
        itemId: `${name}#${index}`,
        skillId: `${name}-skill-${index % 3}`,
      })),
    );

    const [full] = listMockOptions({ goalAreas: subjects, structure: camara });

    const plan = full
      ? planOptionMock({ candidates: bank, option: full, structure: camara })
      : null;

    const asked = (plan?.sections[0]?.itemIds ?? []).map((id) => id.split("#")[0]);

    expect(asked).toStrictEqual(subjects.flatMap((name) => Array.from({ length: 10 }, () => name)));
  });

  it("asks a subject's mock the questions of the plan's area for it, never a similar subject's", () => {
    const options = listMockOptions({ goalAreas: OAB_AREAS, structure: OAB });
    const child = options.find((option) => option.area === "Direito da Criança e do Adolescente");
    const civil = options.find((option) => option.area === "Direito Civil");

    if (!child || !civil) {
      throw new Error("Expected the ECA's and Direito Civil's options");
    }

    const oabBank = [
      ...candidates("Estatuto da Criança e do Adolescente", 25),
      ...candidates("Direito Civil", 25),
      ...candidates("Direito Processual Civil", 25),
    ];

    const childPlan = planOptionMock({ candidates: oabBank, option: child, structure: OAB });
    const civilPlan = planOptionMock({ candidates: oabBank, option: civil, structure: OAB });

    expect(childPlan.sections[0]?.itemIds).toHaveLength(20);

    expect(childPlan.sections[0]?.itemIds.every((id) => id.startsWith("Estatuto da Criança"))).toBe(
      true,
    );

    expect(civilPlan.sections[0]?.itemIds.every((id) => id.startsWith("Direito Civil"))).toBe(true);
  });

  it("asks each of a day's subjects its share, by the plan's full area names, never the essay", () => {
    const dayTwo = listMockOptions({ goalAreas: GOAL_AREAS, structure: TWO_DAYS }).find(
      (option) => option.day === 2 && option.kind === "full",
    );

    if (!dayTwo) {
      throw new Error("Expected day two");
    }

    const fullNames = [
      ...candidates("Ciências da Natureza e suas Tecnologias", 80),
      ...candidates("Matemática e suas Tecnologias", 60),
      ...candidates("Redação", 10),
    ];

    const plan = planOptionMock({ candidates: fullNames, option: dayTwo, structure: TWO_DAYS });
    const asked = plan.sections.flatMap((section) => section.itemIds);
    const count = (prefix: string) => asked.filter((id) => id.startsWith(prefix)).length;

    expect(plan.sections[0]?.name).toBe("Ciências da Natureza e Matemática");
    expect(count("Ciências da Natureza")).toBe(45);
    expect(count("Matemática")).toBe(45);
    expect(count("Redação")).toBe(0);
  });

  it("keeps a full mock in the exam's proportions with new questions only, short of what the bank lacks", () => {
    const oab: ExamStructure = {
      ...OAB,
      mock: OAB.mock && {
        ...OAB.mock,
        sections: [
          { day: null, kind: "objective", minutes: 75, name: "Prova objetiva", questions: 20 },
        ],
        timeLimitMinutes: 75,
        totalQuestions: 20,
      },
      subjects: [
        subject("Ética Profissional", 8),
        subject("Direito Civil", 6),
        subject("Direito Penal", 6),
      ],
    };

    const answered = (area: string, count: number) =>
      candidates(area, count).map((candidate) => ({
        ...candidate,
        answered: true,
        itemId: `${candidate.itemId}-answered`,
      }));

    const oabBank = [
      ...candidates("Ética Profissional", 3),
      ...answered("Ética Profissional", 20),
      ...candidates("Direito Civil", 1),
      ...candidates("Direito Penal", 6),
    ];

    const [full] = listMockOptions({
      goalAreas: ["Ética Profissional", "Direito Civil", "Direito Penal"],
      structure: oab,
    });

    if (!full) {
      throw new Error("Expected the full exam");
    }

    const plan = planOptionMock({ candidates: oabBank, option: full, structure: oab });
    const asked = plan.sections.flatMap((section) => section.itemIds);
    const count = (prefix: string) => asked.filter((id) => id.startsWith(prefix)).length;

    expect({
      civil: count("Direito Civil"),
      criminal: count("Direito Penal"),
      ethics: count("Ética Profissional"),
    }).toStrictEqual({ civil: 1, criminal: 6, ethics: 3 });

    expect(asked.some((id) => id.endsWith("-answered"))).toBe(false);
    expect(plan.reused).toBe(0);
    expect(plan.minutes).toBe(38);
  });
});

describe(getMockQuestionsShortfall, () => {
  const dayTwo = listMockOptions({ goalAreas: GOAL_AREAS, structure: TWO_DAYS }).find(
    (option) => option.day === 2 && option.kind === "full",
  );

  const skillIds = ["Matemática-skill-0", "Matemática-skill-1", "Matemática-skill-2"];

  function shortfall(bank: MockCandidate[]) {
    if (!dayTwo) {
      throw new Error("Expected day two");
    }

    return getMockQuestionsShortfall({
      candidates: bank,
      mix: getMockFormatMix(TWO_DAYS),
      option: dayTwo,
      plan: planOptionMock({ candidates: bank, option: dayTwo, structure: TWO_DAYS }),
      skills: skillIds.map((id) => ({ area: "Matemática", id })),
      structure: TWO_DAYS,
    });
  }

  it("asks for each skill's share when the bank is short of the mock's questions", () => {
    expect(shortfall(candidates("Matemática", 9))).toStrictEqual([
      { format: getMockFormatMix(null)[0], questionsPerSkill: 12, skillIds },
    ]);
  });

  it("asks for nothing when the bank holds the mock's questions", () => {
    expect(
      shortfall([...candidates("Matemática", 45), ...candidates("Ciências da Natureza", 45)]),
    ).toStrictEqual([]);
  });
});

describe("an adaptive SAT with an empty bank", () => {
  it("asks for enough questions of each format to fill both routes of every module", () => {
    const structure = satStructure();

    const full = listMockOptions({
      goalAreas: structure.subjects.map(({ name }) => name),
      structure,
    }).find((option) => option.kind === "full");

    if (!full) {
      throw new Error("Expected the full exam");
    }

    const writesFor = (bank: MockCandidate[]) =>
      getMockQuestionsShortfall({
        candidates: bank,
        mix: getMockFormatMix(structure),
        option: full,
        plan: planOptionMock({ candidates: bank, option: full, structure }),
        skills: structure.subjects.map(({ name }) => ({ area: name, id: name })),
        structure,
      });

    const written = writesFor([]).flatMap((write) =>
      write.skillIds.flatMap((area) => satBank(area, write.format.key, write.questionsPerSkill)),
    );

    const plan = planOptionMock({ candidates: written, option: full, structure });

    expect(countPlannedQuestions(plan)).toBe(98);
  });
});

describe("a subject whose skills can't write numbers", () => {
  it("leaves the numeric questions to the subjects that can, so writing fills the paper", () => {
    const citation = { passage: "…", sourceId: "notice" };

    const structure: ExamStructure = {
      formats: [
        { citation, description: "", kind: "multipleChoice", options: 4 },
        { citation, description: "", kind: "numeric", options: null },
      ],
      mock: {
        adaptive: false,
        citations: [],
        order: null,
        scoring: { description: "", method: "raw" },
        sections: [{ day: null, kind: "objective", minutes: 60, name: "Paper", questions: 12 }],
        timeLimitMinutes: 60,
        totalQuestions: 12,
      },
      rules: [],
      subjects: ["Physics", "History"].map((name) => ({
        citation,
        name,
        questions: null,
        topics: [],
        weight: null,
      })),
    };

    const full = listMockOptions({ goalAreas: ["Physics", "History"], structure }).find(
      (option) => option.kind === "full",
    );

    if (!full) {
      throw new Error("Expected the full exam");
    }

    const writesFor = (bank: MockCandidate[]) =>
      getMockQuestionsShortfall({
        candidates: bank,
        mix: getMockFormatMix(structure),
        option: full,
        plan: planOptionMock({ candidates: bank, option: full, structure }),
        skills: [
          { area: "Physics", id: "Physics" },
          { area: "History", id: "History", isQuantitative: false },
        ],
        structure,
      });

    const written = writesFor([]).flatMap((write) =>
      write.skillIds.flatMap((area) => satBank(area, write.format.key, write.questionsPerSkill)),
    );

    expect(
      countPlannedQuestions(planOptionMock({ candidates: written, option: full, structure })),
    ).toBe(12);
  });
});

describe("a qualifying first phase that retests the written phase's subjects", () => {
  it("splits the first phase's items among every area it asks, the written phase's included", () => {
    const shares = getSubjectShares(cacdStructure());

    expect(shares.map((share) => [share.name, share.group, share.questions])).toStrictEqual(
      [...CACD_SHARED, "História Mundial"].map((name) => [name, "Primeira Fase", 30]),
    );
  });

  it("asks no objective subject on a day that has only written tests", () => {
    const structure = cacdStructure();
    const goalAreas = structure.subjects.map((item) => item.name);

    const days = listMockOptions({ goalAreas, structure }).filter(
      (option) => option.kind === "full",
    );

    expect(days.find((option) => option.day === 1)?.areas).toStrictEqual([
      ...CACD_SHARED,
      "História Mundial",
    ]);

    expect(days.filter((option) => option.day === 2).map((option) => option.areas)).toStrictEqual([
      [],
    ]);
  });
});

describe("a choice whose options a written test is also named after", () => {
  it("seats the objective questions of a subject with a written namesake", () => {
    const goalAreas = ["Control", "Accounting"];

    const structure: ExamStructure = {
      ...OAB,
      mock: OAB.mock && {
        ...OAB.mock,
        sections: [
          { day: null, kind: "objective", minutes: 80, name: "Objective test", questions: 40 },
          { day: null, kind: "written", minutes: 60, name: "Control", questions: null },
        ],
        totalQuestions: 40,
      },
      subjects: goalAreas.map((name) => ({ ...subject(name, 20), group: "Objective test" })),
    };

    const bank = goalAreas.flatMap((area) => candidates(area, 30));
    const options = listMockOptions({ goalAreas, structure });

    expect(options.filter(({ kind }) => kind === "area").map(({ area }) => area)).toStrictEqual(
      goalAreas,
    );

    for (const option of options.filter(({ kind }) => kind === "full" || kind === "objective")) {
      const plan = planOptionMock({ candidates: bank, option, structure });

      expect(plan.sections[0]?.itemIds).toHaveLength(40);
      expect(plan.sections[0]?.itemIds.filter((id) => id.startsWith("Control"))).toHaveLength(20);
    }
  });

  it("keeps asking the options' stated questions", () => {
    const citation = { passage: "…", sourceId: "notice" };
    const option = { choiceGroup: "Language", group: "Objective", topics: [], weight: null };

    const structure: ExamStructure = {
      formats: [],
      mock: {
        adaptive: false,
        citations: [],
        order: null,
        scoring: { description: "", method: "raw" },
        sections: [
          { day: null, kind: "objective", minutes: 60, name: "Objective", questions: 40 },
          { day: null, kind: "written", minutes: 60, name: "Language", questions: null },
        ],
        timeLimitMinutes: null,
        totalQuestions: 40,
      },
      rules: [],
      subjects: [
        { citation, group: "Objective", name: "Math", questions: 30, topics: [], weight: null },
        { ...option, citation, name: "English", questions: 10 },
        { ...option, citation, name: "French", questions: 10 },
      ],
    };

    expect(getSubjectShares(structure).map((share) => share.name)).toStrictEqual([
      "Math",
      "English",
      "French",
    ]);
  });
});
