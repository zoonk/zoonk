import { describe, expect, it } from "vitest";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import {
  type MockCandidate,
  countPlannedQuestions,
  getMockClock,
  getPlannedItemIds,
  getWeeklyMockMinutes,
  outlineMock,
  planMock,
} from "./mock-plan";

const citation = { passage: "", sourceId: "notice" };

function structure(mock: Partial<NonNullable<ExamStructure["mock"]>>): ExamStructure {
  return {
    formats: [],
    mock: {
      adaptive: false,
      citations: [],
      order: null,
      scoring: { description: "", method: "itemResponseTheory" },
      sections: [],
      timeLimitMinutes: null,
      totalQuestions: null,
      ...mock,
    },
    rules: [],
    subjects: [{ citation, name: "Math", questions: 45, topics: [], weight: null }],
  };
}

const ENEM = structure({
  sections: [
    {
      day: 1,
      kind: "objective",
      minutes: 330,
      name: "Languages, Humanities and essay",
      questions: 90,
    },
    { day: 2, kind: "objective", minutes: 300, name: "Natural Sciences and Math", questions: 90 },
  ],
  totalQuestions: 180,
});

function candidates(area: string, count: number, skills = 3): MockCandidate[] {
  return Array.from({ length: count }, (_, index) => ({
    answered: false,
    area,
    difficulty: (index % 3) - 1,
    itemFormat: "multipleChoice",
    itemId: `${area}-${index}`,
    skillId: `${area}-skill-${index % skills}`,
  }));
}

function textOf(id: string, areas: readonly string[]): MockCandidate[] {
  return areas.map((area, position) => ({
    answered: false,
    area,
    difficulty: 0,
    itemFormat: "multipleChoice",
    itemId: `${id}-${position}`,
    set: { id, position, size: areas.length },
    skillId: `${area}-skill-0`,
  }));
}

const BANK = [
  ...candidates("Math", 40),
  ...candidates("Natural Sciences", 40),
  ...candidates("Humanities", 40),
  ...candidates("Languages", 40),
];

function sectioned(name: string, questions: number) {
  return { day: null, kind: "objective" as const, minutes: questions, name, questions };
}

function format(described: Partial<ExamStructure["formats"][number]>) {
  return { citation, description: "", kind: "multipleChoice" as const, options: 5, ...described };
}

function formatted(area: string, key: string): MockCandidate[] {
  return candidates(area, 6).map((candidate) => ({
    ...candidate,
    format: key,
    itemId: `${area}-${key}-${candidate.itemId}`,
  }));
}

describe(planMock, () => {
  it("asks a JEE's numbers only in the subject the notice ties them to, and its choices in all", () => {
    const subjects = ["Physics", "Chemistry", "Mathematics"];

    const exam = {
      ...structure({ sections: subjects.map((name) => sectioned(name, 6)) }),
      formats: [
        format({ options: 4 }),
        format({ kind: "numeric", options: null, sections: ["Mathematics"] }),
      ],
      subjects: subjects.map((name) => ({
        citation,
        name,
        questions: 6,
        topics: [],
        weight: null,
      })),
    };

    const bank = subjects.flatMap((area) => [
      ...formatted(area, "choice:4"),
      ...formatted(area, "numeric:number:"),
    ]);

    const plan = planMock({
      adaptive: false,
      candidates: bank,
      fullLength: true,
      mockNumber: 0,
      structure: exam,
    });

    expect(plan.formatsWanted).toStrictEqual({ "choice:4": 15, "numeric:number:": 3 });

    expect(
      plan.sections.map(
        (section) => section.itemIds.filter((id) => id.includes("numeric:number:")).length,
      ),
    ).toStrictEqual([0, 0, 3]);
  });

  it("keeps each paper's questions to the subjects grouped under it", () => {
    const exam = {
      ...structure({ sections: [sectioned("Paper 1", 6), sectioned("Paper 2", 6)] }),
      formats: [
        format({ options: 4 }),
        format({ kind: "numeric", options: null, sections: ["Paper 2"] }),
      ],
      subjects: [
        { citation, group: "Paper 1", name: "History", questions: 6, topics: [], weight: null },
        { citation, group: "Paper 2", name: "Mathematics", questions: 6, topics: [], weight: null },
      ],
    };

    const plan = planMock({
      adaptive: false,
      candidates: ["History", "Mathematics"].flatMap((area) => [
        ...formatted(area, "choice:4"),
        ...formatted(area, "numeric:number:"),
      ]),
      fullLength: true,
      mockNumber: 0,
      structure: exam,
    });

    expect(
      plan.sections.map((section) => section.itemIds.map((id) => id.split("-")[0])),
    ).toStrictEqual([
      Array.from({ length: 6 }, () => "History"),
      Array.from({ length: 6 }, () => "Mathematics"),
    ]);

    expect(plan.formatsWanted).toStrictEqual({ "choice:4": 9, "numeric:number:": 3 });
  });

  it("keeps a section the notice ties no format to, asking the exam's formats there", () => {
    const exam = {
      ...structure({ sections: [sectioned("Verbal", 6), sectioned("Quantitative", 6)] }),
      formats: [
        format({ sections: ["Verbal"] }),
        format({ options: 6, sections: ["Verbal"], select: 2 }),
      ],
      subjects: ["Verbal", "Quantitative"].map((name) => ({
        citation,
        name,
        questions: 6,
        topics: [],
        weight: null,
      })),
    };

    const plan = planMock({
      adaptive: false,
      candidates: [...formatted("Verbal", "choice:5"), ...formatted("Quantitative", "choice:5")],
      fullLength: true,
      mockNumber: 0,
      structure: exam,
    });

    expect(plan.sections.map(({ name, questions }) => ({ name, questions }))).toStrictEqual([
      { name: "Verbal", questions: 6 },
      { name: "Quantitative", questions: 6 },
    ]);
  });

  it("never plans objective questions in a written section", () => {
    const exam = {
      ...structure({
        sections: [
          sectioned("Verbal", 6),
          { ...sectioned("Analytical Writing", 0), kind: "written" as const },
        ],
      }),
      formats: [
        format({ sections: ["Verbal"] }),
        format({ kind: "numeric", options: null, sections: ["Quantitative"] }),
        format({ kind: "essay", options: null, sections: ["Analytical Writing"] }),
      ],
      subjects: ["Verbal", "Quantitative"].map((name) => ({
        citation,
        name,
        questions: 6,
        topics: [],
        weight: null,
      })),
    };

    const plan = planMock({
      adaptive: false,
      candidates: [
        ...formatted("Verbal", "choice:5"),
        ...formatted("Analytical Writing", "numeric:number:"),
      ],
      fullLength: true,
      mockNumber: 0,
      structure: exam,
    });

    expect(plan.sections.map((section) => section.name)).toStrictEqual(["Verbal"]);
    expect(plan.formatsWanted).toStrictEqual({ "choice:5": 6 });
  });

  it("keeps choice everywhere alongside numeric questions in Section B", () => {
    const exam = {
      ...structure({ sections: [sectioned("Section A", 6), sectioned("Section B", 6)] }),
      formats: [
        format({ sections: ["Section A", "Section B"] }),
        format({ kind: "numeric", options: null, sections: ["Section B"] }),
      ],
      subjects: [],
    };

    const bank = [
      ...formatted("Section A", "choice:5"),
      ...formatted("Section B", "choice:5"),
      ...formatted("Section B", "numeric:number:"),
    ];

    const plan = planMock({
      adaptive: false,
      candidates: bank,
      fullLength: true,
      mockNumber: 0,
      structure: exam,
    });

    expect(plan.sections.map((section) => section.itemIds.length)).toStrictEqual([6, 6]);
    expect(plan.formatsWanted).toStrictEqual({ "choice:5": 9, "numeric:number:": 3 });
  });

  it("sits half of one exam day at the real pace, with only that day's areas", () => {
    const plan = planMock({
      adaptive: false,
      candidates: BANK,
      fullLength: false,
      mockNumber: 1,
      structure: ENEM,
    });

    expect(plan.day).toBe(2);
    expect(plan.sections).toHaveLength(1);
    expect(plan.sections[0]).toMatchObject({ minutes: 150, questions: 45 });

    const ids = plan.sections[0]?.itemIds ?? [];

    expect(ids.every((id) => id.startsWith("Math") || id.startsWith("Natural Sciences"))).toBe(
      true,
    );

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("asks each section only the formats the notice asks there, in their shares", () => {
    const exam = {
      ...structure({
        sections: [
          sectioned("Verbal Reasoning (Section 1)", 6),
          sectioned("Quantitative Reasoning (Section 1)", 6),
        ],
      }),
      formats: [
        format({ options: 4, sections: ["Quantitative Reasoning"] }),
        format({ sections: ["Verbal Reasoning"] }),
        format({ options: 6, sections: ["Verbal Reasoning"], select: 2 }),
        format({ kind: "numeric", options: null, sections: ["Quantitative Reasoning"] }),
      ],
      subjects: ["Verbal Reasoning", "Quantitative Reasoning"].map((name) => ({
        citation,
        name,
        questions: 6,
        topics: [],
        weight: null,
      })),
    };

    const plan = planMock({
      adaptive: false,
      candidates: [
        ...formatted("Verbal Reasoning", "choice:4"),
        ...formatted("Verbal Reasoning", "choice:5"),
        ...formatted("Verbal Reasoning", "picks:2"),
        ...formatted("Quantitative Reasoning", "choice:4"),
        ...formatted("Quantitative Reasoning", "numeric:number:"),
      ],
      fullLength: true,
      mockNumber: 0,
      structure: exam,
    });

    const [verbal, quantitative] = plan.sections.map((section) =>
      section.itemIds.map((id) => id.split("-")[1]),
    );

    expect(verbal?.toSorted()).toStrictEqual([
      "choice:5",
      "choice:5",
      "choice:5",
      "picks:2",
      "picks:2",
      "picks:2",
    ]);

    expect(quantitative?.toSorted()).toStrictEqual([
      "choice:4",
      "choice:4",
      "choice:4",
      "numeric:number:",
      "numeric:number:",
      "numeric:number:",
    ]);

    expect(plan.formatsWanted).toStrictEqual({
      "choice:4": 3,
      "choice:5": 3,
      "numeric:number:": 3,
      "picks:2": 3,
    });
  });

  it("never fills a section with another area's questions, or with questions of no known area", () => {
    const unsorted = Array.from({ length: 30 }, (_, index) => ({
      answered: false,
      area: null,
      difficulty: 0,
      itemFormat: "multipleChoice" as const,
      itemId: `unsorted-${index}`,
      skillId: `unsorted-skill-${index % 3}`,
    }));

    const plan = planMock({
      adaptive: false,
      candidates: [...candidates("Languages", 30), ...unsorted, ...candidates("Math", 6)],
      fullLength: false,
      mockNumber: 1,
      structure: ENEM,
    });

    expect(plan.day).toBe(2);
    expect(plan.sections[0]?.name).toBe("Natural Sciences and Math");
    expect(plan.sections[0]?.itemIds).toHaveLength(6);
    expect(plan.sections[0]?.itemIds.every((id) => id.startsWith("Math"))).toBe(true);
  });

  it("sits one exam day's subjects when its section names part of each one's official name", () => {
    const enem = structure({
      sections: [
        {
          day: 1,
          kind: "objective",
          minutes: 330,
          name: "Linguagens, Ciências Humanas e redação",
          questions: 90,
        },
        {
          day: 2,
          kind: "objective",
          minutes: 300,
          name: "Ciências da Natureza e Matemática",
          questions: 90,
        },
      ],
      totalQuestions: 180,
    });

    const bank = [
      "Linguagens, Códigos e suas Tecnologias",
      "Ciências Humanas e suas Tecnologias",
      "Ciências da Natureza e suas Tecnologias",
      "Matemática e suas Tecnologias",
    ].flatMap((area) => candidates(area, 40));

    const [day1, day2] = [0, 1].map((mockNumber) =>
      planMock({
        adaptive: false,
        candidates: bank,
        fullLength: false,
        mockNumber,
        structure: enem,
      }),
    );

    expect(day1?.sections[0]?.name).toBe("Linguagens, Ciências Humanas e redação");
    expect(day2?.sections[0]?.name).toBe("Ciências da Natureza e Matemática");

    expect(
      day1?.sections[0]?.itemIds.every(
        (id) => id.startsWith("Linguagens") || id.includes("Humanas"),
      ),
    ).toBe(true);

    expect(
      day2?.sections[0]?.itemIds.every(
        (id) => id.includes("Natureza") || id.startsWith("Matemática"),
      ),
    ).toBe(true);
  });

  it("leaves an exam's sections unnamed when no question's area matches any of them", () => {
    const plan = planMock({
      adaptive: false,
      candidates: candidates("Reading", 20),
      fullLength: false,
      mockNumber: 1,
      structure: ENEM,
    });

    expect(plan.sections[0]).toMatchObject({ name: null, questions: 20 });
  });

  it("takes turns between exam days and sits the full day in the final stretch", () => {
    const plan = planMock({
      adaptive: false,
      candidates: BANK,
      fullLength: true,
      mockNumber: 2,
      structure: ENEM,
    });

    expect(plan.day).toBe(1);
    expect(plan.sections[0]?.questions).toBe(80);
    expect(plan.sections[0]?.minutes).toBe(Math.round((330 * 80) / 90));
  });

  it("asks questions the learner never answered first, and answered ones only for the rest, in their order", () => {
    const fresh = candidates("Math", 10);

    const answered = Array.from({ length: 50 }, (_, index) => ({
      answered: true,
      area: "Math",
      difficulty: 0,
      itemFormat: "multipleChoice" as const,
      itemId: `answered-${index}`,
      skillId: `Math-skill-${index % 3}`,
    }));

    const plan = planMock({
      adaptive: false,
      candidates: [...answered, ...fresh],
      fullLength: false,
      mockNumber: 1,
      structure: ENEM,
    });

    expect(new Set(plan.sections[0]?.itemIds)).toStrictEqual(
      new Set([...fresh, ...answered.slice(0, 35)].map((candidate) => candidate.itemId)),
    );
  });

  it("shrinks to the questions the bank has, keeping the pace", () => {
    const plan = planMock({
      adaptive: false,
      candidates: candidates("Math", 12),
      fullLength: false,
      mockNumber: 0,
      structure: structure({ timeLimitMinutes: 60, totalQuestions: 20 }),
    });

    expect(plan).toMatchObject({ day: null, minutes: 30 });
    expect(countPlannedQuestions(plan)).toBe(10);
  });

  it("never asks a question twice when one subject's name sits inside another's", () => {
    const plan = planMock({
      adaptive: false,
      candidates: [
        ...candidates("Direito Civil", 10),
        ...candidates("Direito Processual Civil", 10),
      ],
      fullLength: true,
      mockNumber: 0,
      structure: structure({ timeLimitMinutes: 60, totalQuestions: 16 }),
      subjectShares: [
        { name: "Direito Civil", questions: 8 },
        { name: "Direito Processual Civil", questions: 8 },
      ],
    });

    const asked = plan.sections.flatMap((section) => section.itemIds);

    expect(asked).toHaveLength(16);
    expect(new Set(asked).size).toBe(16);
  });

  it("fills a counted subject's share past a text whose questions would overrun it", () => {
    const audit = candidates("Auditoria", 4, 1);
    const ethics = candidates("Ética", 4, 1);

    const text = textOf("text", ["Auditoria", "Auditoria"]);

    const plan = planMock({
      adaptive: false,
      candidates: [...audit.slice(0, 3), ...text, ...audit.slice(3), ...ethics],
      fullLength: true,
      mockNumber: 0,
      structure: structure({ timeLimitMinutes: 60, totalQuestions: 8 }),
      subjectShares: [
        { name: "Auditoria", questions: 4 },
        { name: "Ética", questions: 4 },
      ],
    });

    expect(getPlannedItemIds(plan).toSorted()).toStrictEqual(
      [...audit, ...ethics].map(({ itemId }) => itemId).toSorted(),
    );
  });

  it("counts each question of a text against its own subject's share", () => {
    const bank = [
      ...textOf("shared", ["Auditoria", "Ética"]),
      ...candidates("Auditoria", 1, 1),
      ...candidates("Ética", 1, 1),
    ];

    const plan = planMock({
      adaptive: false,
      candidates: bank,
      fullLength: true,
      mockNumber: 0,
      structure: structure({ timeLimitMinutes: 60, totalQuestions: 4 }),
      subjectShares: [
        { name: "Auditoria", questions: 2 },
        { name: "Ética", questions: 2 },
      ],
    });

    expect(getPlannedItemIds(plan).toSorted()).toStrictEqual(
      bank.map(({ itemId }) => itemId).toSorted(),
    );
  });

  it("seats a text that opens with an uncounted subject's question before the counted singles after it", () => {
    const bank = [
      ...textOf("text", ["História", "Auditoria"]),
      ...candidates("Auditoria", 2, 1),
      ...candidates("Ética", 1, 1),
    ];

    const plan = planMock({
      adaptive: false,
      candidates: bank,
      fullLength: true,
      mockNumber: 0,
      structure: structure({ timeLimitMinutes: 60, totalQuestions: 4 }),
      subjectShares: [
        { name: "Auditoria", questions: 2 },
        { name: "Ética", questions: 1 },
      ],
    });

    expect(getPlannedItemIds(plan).toSorted()).toStrictEqual(
      ["text-0", "text-1", "Auditoria-0", "Ética-0"].toSorted(),
    );
  });

  it("leaves a text out when its questions from uncounted subjects would take more than their seats", () => {
    const fits = [
      ...textOf("second", ["Ética", "Ética"]),
      ...textOf("third", ["Auditoria", "História"]),
    ];

    const plan = planMock({
      adaptive: false,
      candidates: [...textOf("first", ["Auditoria", "História", "História"]), ...fits],
      fullLength: true,
      mockNumber: 0,
      structure: structure({ timeLimitMinutes: 60, totalQuestions: 4 }),
      subjectShares: [
        { name: "Auditoria", questions: 1 },
        { name: "Ética", questions: 2 },
      ],
    });

    expect(getPlannedItemIds(plan).toSorted()).toStrictEqual(
      fits.map(({ itemId }) => itemId).toSorted(),
    );
  });

  it.each([
    { fullLength: true, kind: "full-length" },
    { fullLength: false, kind: "weekly" },
  ])("fills $kind routed modules with counted subject shares", ({ fullLength }) => {
    const plan = planMock({
      adaptive: true,
      candidates: [...candidates("Info", 100), ...candidates("Expression", 100)],
      fullLength,
      mockNumber: 0,
      structure: structure({
        adaptive: true,
        sections: [
          { day: null, kind: "objective", minutes: 35, name: "Verbal, module 1", questions: 12 },
          { day: null, kind: "objective", minutes: 35, name: "Verbal, module 2", questions: 15 },
        ],
      }),
      subjectShares: [
        { name: "Info", questions: 13 },
        { name: "Expression", questions: 14 },
      ],
    });

    const wanted = fullLength ? 15 : 8;

    expect(plan.sections[1]?.questions).toBe(wanted);
    expect(plan.sections[1]?.routing?.easier).toHaveLength(wanted);
    expect(plan.sections[1]?.routing?.harder).toHaveLength(wanted);
  });

  it("holds an adaptive exam's second module until the first is done", () => {
    const plan = planMock({
      adaptive: true,
      candidates: candidates("Math", 30),
      fullLength: true,
      mockNumber: 0,
      structure: structure({
        adaptive: true,
        sections: [
          { day: null, kind: "objective", minutes: 35, name: "Math, module 1", questions: 10 },
          { day: null, kind: "objective", minutes: 35, name: "Math, module 2", questions: 10 },
        ],
      }),
    });

    const [first, second] = plan.sections;

    expect(first?.itemIds).toHaveLength(10);
    expect(second?.itemIds).toStrictEqual([]);
    expect(second?.routing?.easier).toHaveLength(10);
    expect(second?.routing?.harder).toHaveLength(10);
    expect(countPlannedQuestions(plan)).toBe(20);
    expect(Object.values(plan.formatsWanted ?? {}).reduce((sum, count) => sum + count, 0)).toBe(30);
    expect(second?.routing?.easier.some((id) => second.routing?.harder.includes(id))).toBe(false);

    const reserved = getPlannedItemIds(plan);

    expect(
      reserved.some((id) => first?.itemIds.includes(id) && second?.routing?.easier.includes(id)),
    ).toBe(false);
  });
});

describe("a mock of an exam with tools and breaks", () => {
  it("carries each section's tools and the break after it, as the notice states them", () => {
    const sat = structure({
      sections: [
        {
          breakAfterMinutes: 10,
          day: null,
          kind: "objective",
          minutes: 64,
          name: "Reading and Writing",
          questions: 54,
          tools: "No calculator.",
        },
        {
          day: null,
          kind: "objective",
          minutes: 70,
          name: "Math",
          questions: 44,
          tools: "Calculator allowed. Reference sheet provided.",
        },
      ],
    });

    const plan = planMock({
      adaptive: false,
      candidates: [...candidates("Reading and Writing", 60), ...candidates("Math", 50)],
      fullLength: true,
      mockNumber: 0,
      structure: sat,
    });

    expect(
      plan.sections.map(({ breakAfterMinutes, name, tools }) => ({
        breakAfterMinutes,
        name,
        tools,
      })),
    ).toStrictEqual([
      { breakAfterMinutes: 10, name: "Reading and Writing", tools: "No calculator." },
      {
        breakAfterMinutes: null,
        name: "Math",
        tools: "Calculator allowed. Reference sheet provided.",
      },
    ]);
  });
});

describe(getWeeklyMockMinutes, () => {
  it("reserves half of the first exam day on regular weeks and all of it in the final stretch", () => {
    expect(getWeeklyMockMinutes({ fullLength: false, structure: ENEM })).toBe(165);
    expect(getWeeklyMockMinutes({ fullLength: true, structure: ENEM })).toBe(330);
    expect(getWeeklyMockMinutes({ fullLength: false, structure: null })).toBe(69);
  });
});

function sitting(name: string) {
  return { day: 1, kind: "objective" as const, minutes: 210, name, questions: null };
}

describe(outlineMock, () => {
  it("outlines the exam day the planned mock copies", () => {
    expect(outlineMock({ day: 2, fullLength: true, structure: ENEM })).toMatchObject({
      day: 2,
      sections: [{ name: "Natural Sciences and Math", questions: 90 }],
    });
  });

  it("outlines the first exam day by default", () => {
    expect(outlineMock({ fullLength: true, structure: ENEM }).day).toBe(1);
  });

  it("splits the exam's total among sittings the notice gives no count of their own", () => {
    const twoSittings = structure({
      sections: [
        sitting("Primeira Fase — primeiro período"),
        sitting("Primeira Fase — segundo período"),
        { day: 2, kind: "written", minutes: 240, name: "Língua Portuguesa", questions: null },
      ],
      totalQuestions: 240,
    });

    expect(
      outlineMock({ day: 1, fullLength: true, structure: twoSittings }).sections.map(
        (section) => section.questions,
      ),
    ).toStrictEqual([120, 120]);
  });

  it("leaves a listening section's questions out of what the uncounted sittings share", () => {
    const withListening = structure({
      sections: [
        {
          day: 1,
          kind: "listening",
          minutes: 45,
          name: "Listening",
          questions: null,
          tasks: [
            { count: 30, description: "Conversations" },
            { count: 70, description: "Talks" },
          ],
        },
        { day: 1, kind: "objective", minutes: 75, name: "Reading", questions: null },
      ],
      totalQuestions: 200,
    });

    expect(
      outlineMock({ day: 1, fullLength: true, structure: withListening }).sections.find(
        (section) => section.name === "Reading",
      )?.questions,
    ).toBe(100);
  });
});

describe("a mock of an exam with a written test", () => {
  const essay = {
    citation,
    description:
      "Duas questões discursivas de até 20 linhas cada e uma peça técnica de até 50 linhas.",
    kind: "essay" as const,
    options: null,
  };

  const camara: ExamStructure = {
    ...structure({
      scoring: { description: "", method: "wrongCancelsRight" },
      sections: [
        {
          day: null,
          kind: "objective",
          minutes: 300,
          name: "Provas objetivas (P1 e P2)",
          questions: 180,
        },
        {
          day: null,
          kind: "written",
          minutes: 180,
          name: "Prova discursiva (P3)",
          questions: null,
          tasks: [
            { count: 2, description: "questões discursivas de até 20 linhas", key: "questions" },
            { count: 1, description: "peça técnica de até 50 linhas", key: "technical" },
          ],
        },
      ],
    }),
    formats: [essay],
  };

  it("reserves the whole exam day for a full mock, a written test with its own time included", () => {
    expect(getWeeklyMockMinutes({ fullLength: true, structure: camara })).toBe(480);
    expect(getWeeklyMockMinutes({ fullLength: false, structure: camara })).toBe(150);
  });

  it("never fills the written test with objective questions: it lists what the notice asks", () => {
    const outline = outlineMock({ fullLength: true, structure: camara });

    expect(
      outline.sections.map((section) => [section.name, section.questions, section.minutes]),
    ).toStrictEqual([["Provas objetivas (P1 e P2)", 180, 300]]);

    expect(outline.written).toMatchObject([
      {
        asked: false,
        minutes: 180,
        name: "Prova discursiva (P3)",
        tasks: [
          { count: 2, description: "questões discursivas de até 20 linhas" },
          { count: 1, description: "peça técnica de até 50 linhas" },
        ],
      },
    ]);

    const planned = planMock({
      adaptive: false,
      candidates: candidates("Língua Portuguesa", 200, 10),
      fullLength: false,
      mockNumber: 0,
      structure: camara,
    });

    expect(countPlannedQuestions(planned)).toBe(90);
    expect(planned.written).toStrictEqual([]);
  });

  it("sits the written test with the exam's essays, on its own clock, in a full mock", () => {
    const essays = [
      { itemId: "e1", taskKey: "questions" },
      { itemId: "e2", taskKey: "questions" },
      { itemId: "e3", taskKey: "technical" },
      { itemId: "e4", taskKey: "questions" },
    ];

    const full = planMock({
      adaptive: false,
      candidates: candidates("Língua Portuguesa", 200, 10),
      essays,
      fullLength: true,
      mockNumber: 0,
      structure: camara,
    });

    expect(
      full.sections.map((section) => [
        section.name,
        section.questions,
        section.minutes,
        section.essays,
      ]),
    ).toStrictEqual([
      ["Provas objetivas (P1 e P2)", 180, 300, []],
      ["Prova discursiva (P3)", 0, 180, ["e1", "e2", "e3"]],
    ]);

    expect(full.minutes).toBe(480);

    expect(full.written.map(({ asked, name }) => ({ asked, name }))).toStrictEqual([
      { asked: true, name: "Prova discursiva (P3)" },
    ]);

    const half = planMock({
      adaptive: false,
      candidates: candidates("Língua Portuguesa", 200, 10),
      essays,
      fullLength: false,
      mockNumber: 0,
      structure: camara,
    });

    expect(half.sections.flatMap((section) => section.essays)).toStrictEqual([]);
  });

  it("asks an essay the day's section names on that section's clock, its essay first", () => {
    const enem: ExamStructure = {
      ...ENEM,
      formats: [{ ...essay, description: "Redação dissertativo-argumentativa" }],
      mock: ENEM.mock && {
        ...ENEM.mock,
        sections: [
          {
            day: 1,
            kind: "objective",
            minutes: 330,
            name: "Linguagens, Ciências Humanas e redação",
            questions: 90,
          },
          {
            day: 1,
            kind: "written",
            minutes: null,
            name: "Redação",
            questions: null,
            tasks: [{ count: 1, description: "Redação", key: "redacao" }],
          },
          {
            day: 2,
            kind: "objective",
            minutes: 300,
            name: "Ciências da Natureza e Matemática",
            questions: 90,
          },
        ],
      },
      subjects: [
        ...ENEM.subjects,
        { citation, name: "Redação", questions: null, topics: [], weight: null },
      ],
    };

    const day1 = planMock({
      adaptive: false,
      candidates: candidates("Languages", 120),
      essays: [
        { itemId: "other", taskKey: "other" },
        { itemId: "redacao", taskKey: "redacao" },
      ],
      fullLength: true,
      mockNumber: 0,
      structure: enem,
    });

    expect(day1.sections).toHaveLength(1);
    expect(day1.sections[0]).toMatchObject({ essays: ["redacao"], minutes: 330, questions: 90 });

    expect(day1.written.map(({ asked, name }) => ({ asked, name }))).toStrictEqual([
      { asked: true, name: "Redação" },
    ]);

    const without = planMock({
      adaptive: false,
      candidates: candidates("Languages", 120),
      fullLength: true,
      mockNumber: 0,
      structure: enem,
    });

    expect(without.sections[0]).toMatchObject({ essays: [], minutes: 330 });

    expect(without.written.map(({ asked, name }) => ({ asked, name }))).toStrictEqual([
      { asked: false, name: "Redação" },
    ]);
  });

  it.each([
    { fullLength: false, minutes: 150, quotas: [20, 20, 45] },
    { fullLength: true, minutes: 300, quotas: [40, 40, 90] },
  ])(
    "keeps the CGU paper's notice count and clock at $minutes minutes",
    ({ fullLength, minutes, quotas }) => {
      const exam = structure({
        sections: [40, 40, 90].map((questions, index) => ({
          day: null,
          kind: "objective",
          minutes: null,
          name: `Paper ${index}`,
          questions,
        })),
        timeLimitMinutes: 300,
        totalQuestions: 170,
      });

      const plan = outlineMock({ fullLength, structure: exam });

      expect.soft(plan.sections.map((section) => section.questions)).toStrictEqual(quotas);
      expect.soft(plan.sections.reduce((total, part) => total + part.minutes, 0)).toBe(minutes);
      expect(getMockClock({ day: null, fullLength, structure: exam })).toBe(minutes);
    },
  );
});
