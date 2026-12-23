import { describe, expect, it } from "vitest";
import { cacdStructure } from "../../library/exams/_test-utils/cacd-structure";
import { type ExamStructure, examStructureSchema } from "../../library/exams/blueprint-contract";
import { listWrittenTasks } from "../../library/exams/written-tasks";
import { getWritingScope } from "../essays/_utils/writing-scope";
import {
  BIOLOGY,
  CHEMISTRY,
  EXANI_STRUCTURE,
  EXPERIMENTAL,
  LAW,
  MODULES,
  PREMED,
  SOCIAL,
} from "./_test-utils/choice-blueprint";
import { findChosenOptions, listChoiceGroups, listCountedSubjects } from "./choice-groups";
import { listExamChoiceViews } from "./exam-choice-views";
import {
  type ExamPicks,
  NO_EXAM_PICKS,
  findPartAreas,
  listUnchosenSubjects,
  toChosenStructure,
} from "./exam-choices";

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

const SPANISH = { group: FOREIGN, subjects: ["Língua Espanhola"] };
const spanish = [SPANISH];

function names(structure: ExamStructure) {
  return structure.subjects.map((item) => [item.name, item.questions]);
}

describe(listChoiceGroups, () => {
  it("lists each choice with its options in the notice's order", () => {
    expect(
      listChoiceGroups(enem).map((group) => [
        group.name,
        group.options.map((option) => option.name),
      ]),
    ).toStrictEqual([[FOREIGN, ["Língua Inglesa", "Língua Espanhola"]]]);
  });

  it("has no choice when only one subject names it: one option is no choice", () => {
    const single = enem.subjects.filter((item) => item.name !== "Língua Espanhola");

    expect(listChoiceGroups({ subjects: single })).toStrictEqual([]);
  });
});

describe(listUnchosenSubjects, () => {
  it("leaves every option out until the learner picks one", () => {
    expect([
      ...listUnchosenSubjects({ picks: { examChoices: [], examSubjects: [] }, structure: enem }),
    ]).toStrictEqual(["Língua Inglesa", "Língua Espanhola"]);
  });

  it("keeps only the picked option", () => {
    expect([
      ...listUnchosenSubjects({
        picks: { examChoices: spanish, examSubjects: [] },
        structure: enem,
      }),
    ]).toStrictEqual(["Língua Inglesa"]);
  });

  it("does not switch languages silently when a new reading leaves one option", () => {
    const structure = {
      ...enem,
      subjects: enem.subjects.filter((item) => item.name !== "Língua Espanhola"),
    };

    const picks = { examChoices: spanish, examSubjects: [] };

    expect(names(toChosenStructure({ picks, structure }))).not.toContain("Língua Inglesa");

    expect(listExamChoiceViews({ picks, structure })).toMatchObject([
      {
        group: FOREIGN,
        options: [{ name: "Língua Inglesa" }],
        subjects: [],
        unavailable: ["Língua Espanhola"],
      },
    ]);
  });

  it("reads a pick the notice no longer lists as no pick", () => {
    const stale = [{ group: FOREIGN, subjects: ["Língua Francesa"] }];

    expect(
      listUnchosenSubjects({ picks: { examChoices: stale, examSubjects: [] }, structure: enem })
        .size,
    ).toBe(2);
  });
});

describe(toChosenStructure, () => {
  it("is the exam as the learner takes it: the picked option, counted inside its subject once", () => {
    expect(
      names(
        toChosenStructure({ picks: { examChoices: spanish, examSubjects: [] }, structure: enem }),
      ),
    ).toStrictEqual([
      [LANGUAGES, 40],
      ["Língua Espanhola", 5],
      ["Matemática e suas Tecnologias", 45],
    ]);
  });

  it("keeps the subject an option is part of whole while nothing is picked", () => {
    expect(
      names(toChosenStructure({ picks: { examChoices: [], examSubjects: [] }, structure: enem })),
    ).toStrictEqual([
      [LANGUAGES, 45],
      ["Matemática e suas Tecnologias", 45],
    ]);
  });

  it("takes an option's count from the latest edition when the notice gives none", () => {
    const past: ExamStructure = {
      ...enem,
      pastQuestions: {
        checkedAt: "2026-10-01T00:00:00.000Z",
        edition: "2025",
        source: null,
        subjects: [{ name: "Língua Espanhola", questions: 5 }],
      },
      subjects: enem.subjects.map((item) =>
        item.choiceGroup ? { ...item, questions: null } : item,
      ),
    };

    expect(
      names(
        toChosenStructure({ picks: { examChoices: spanish, examSubjects: [] }, structure: past }),
      ),
    ).toStrictEqual([
      [LANGUAGES, 40],
      ["Língua Espanhola", null],
      ["Matemática e suas Tecnologias", 45],
    ]);
  });
});

describe(listCountedSubjects, () => {
  it("counts a choice once and an option inside another subject not at all", () => {
    expect(listCountedSubjects(enem).map((item) => item.name)).toStrictEqual([
      LANGUAGES,
      "Matemática e suas Tecnologias",
    ]);
  });

  it("counts a choice of separate tests once, by its first option", () => {
    const electives = [
      subject("Korean", 45),
      subject("Physics I", 20, { choiceGroup: "Science elective" }),
      subject("Chemistry I", 20, { choiceGroup: "Science elective" }),
    ];

    expect(listCountedSubjects({ subjects: electives }).map((item) => item.name)).toStrictEqual([
      "Korean",
      "Physics I",
    ]);
  });

  it("counts every elective a learner picked from a range", () => {
    const electives = "Przedmioty dodatkowe";

    const matura: ExamStructure = {
      ...enem,
      choiceGroups: [{ fewest: 1, name: electives, take: 6 }],
      subjects: [
        subject("Matematyka", 45),
        ...["Biologia", "Chemia", "Fizyka"].map((name) =>
          subject(name, 20, { choiceGroup: electives }),
        ),
      ],
    };

    const chosen = toChosenStructure({
      picks: {
        examChoices: [{ group: electives, subjects: ["Biologia", "Chemia"] }],
        examSubjects: [],
      },
      structure: matura,
    });

    expect(listCountedSubjects(chosen).map((item) => item.name)).toStrictEqual([
      "Matematyka",
      "Biologia",
      "Chemia",
    ]);
  });
});

const EXANI = examStructureSchema.parse(EXANI_STRUCTURE);

function modules(subjects: string[]) {
  return (
    findChosenOptions({ choice: { group: MODULES, subjects }, structure: EXANI })?.map(
      (item) => item.name,
    ) ?? null
  );
}

describe(findChosenOptions, () => {
  it("finds the options of the named choice only", () => {
    expect(
      findChosenOptions({ choice: SPANISH, structure: enem })?.map((item) => item.name),
    ).toStrictEqual(["Língua Espanhola"]);

    expect(
      findChosenOptions({ choice: { group: FOREIGN, subjects: [LANGUAGES] }, structure: enem }),
    ).toBeNull();
  });

  it("takes up to as many options as candidates take, in the notice's order", () => {
    expect(modules([CHEMISTRY, BIOLOGY])).toStrictEqual([BIOLOGY, CHEMISTRY]);
    expect(modules([BIOLOGY])).toStrictEqual([BIOLOGY]);
    expect(modules([BIOLOGY, CHEMISTRY, LAW])).toBeNull();
    expect(modules([BIOLOGY, "Medicina"])).toBeNull();
  });

  it("takes an option that fills every place alone, and options taken together only as a pair", () => {
    expect(modules([PREMED])).toStrictEqual([PREMED]);
    expect(modules([PREMED, BIOLOGY])).toBeNull();
    expect(modules([SOCIAL, EXPERIMENTAL])).toStrictEqual([EXPERIMENTAL, SOCIAL]);
    expect(modules([EXPERIMENTAL])).toBeNull();
    expect(modules([EXPERIMENTAL, BIOLOGY])).toBeNull();
  });
});

describe("an exam whose candidates take two of its modules", () => {
  it("counts two modules toward the exam, and has no choice when two modules are all it lists", () => {
    expect(listCountedSubjects(EXANI).map((item) => item.name)).toStrictEqual([
      BIOLOGY,
      LAW,
      "Comprensión lectora",
      "Redacción indirecta",
      "Pensamiento matemático",
    ]);

    const two = EXANI.subjects.filter(
      (item) => item.choiceGroup !== MODULES || [BIOLOGY, CHEMISTRY].includes(item.name),
    );

    expect(listChoiceGroups({ ...EXANI, subjects: two })).toStrictEqual([]);
  });

  it("counts a module that fills both places alone while nothing is picked, when the notice lists it first", () => {
    const first = [
      ...EXANI.subjects.filter((item) => item.name === PREMED),
      ...EXANI.subjects.filter((item) => item.name !== PREMED),
    ];

    expect(
      listCountedSubjects({ ...EXANI, subjects: first })
        .filter((item) => item.choiceGroup)
        .map((item) => item.name),
    ).toStrictEqual([PREMED]);
  });

  it("keeps a module taken only in a pair a pick of the pair when the learner studies part of the exam", () => {
    const studied = { examChoices: [], examSubjects: [BIOLOGY, LAW, SOCIAL] };
    const [view] = listExamChoiceViews({ picks: studied, structure: EXANI });

    expect(view?.options.find((option) => option.name === SOCIAL)?.fixedPick).toStrictEqual([
      EXPERIMENTAL,
      SOCIAL,
    ]);

    const premedAndBiology = { examChoices: [], examSubjects: [PREMED, BIOLOGY] };

    expect(
      listExamChoiceViews({ picks: premedAndBiology, structure: EXANI }).map((item) =>
        item.options.map((option) => option.name),
      ),
    ).toStrictEqual([[BIOLOGY, PREMED]]);
  });

  it("is the exam with the picked modules only", () => {
    const picks = {
      examChoices: [{ group: MODULES, subjects: [BIOLOGY, CHEMISTRY] }],
      examSubjects: [],
    };

    expect(names(toChosenStructure({ picks, structure: EXANI }))).toStrictEqual([
      [BIOLOGY, 24],
      [CHEMISTRY, 24],
      ["Comprensión lectora", 30],
      ["Redacción indirecta", 30],
      ["Pensamiento matemático", 30],
    ]);
  });
});

describe("an exam whose candidates sit any of its electives, or none", () => {
  const ELECTIVES = "Electives";
  const options = ["Biology", "Chemistry", "Physics"];

  const exam: ExamStructure = {
    ...enem,
    choiceGroups: [{ fewest: 0, name: ELECTIVES, take: options.length }],
    subjects: [
      subject("Russian", 27),
      subject("Mathematics", 21),
      ...options.map((name) => subject(name, 25, { choiceGroup: ELECTIVES })),
    ],
  };

  it("asks which electives the learner sits, and studies only the compulsory subjects until then", () => {
    expect(listExamChoiceViews({ picks: NO_EXAM_PICKS, structure: exam })).toMatchObject([
      { group: ELECTIVES, subjects: [], take: options.length },
    ]);

    expect(
      names(toChosenStructure({ picks: NO_EXAM_PICKS, structure: exam })).map(([name]) => name),
    ).toStrictEqual(["Russian", "Mathematics"]);

    const picks = { examChoices: [{ group: ELECTIVES, subjects: ["Physics"] }], examSubjects: [] };

    expect(
      names(toChosenStructure({ picks, structure: exam })).map(([name]) => name),
    ).toStrictEqual(["Russian", "Mathematics", "Physics"]);
  });

  it("takes the electives a learner named as their pick, asking nothing again", () => {
    const named = {
      examChoices: [],
      examSubjects: ["Russian", "Mathematics", "Physics", "Chemistry"],
    };

    expect(listExamChoiceViews({ picks: named, structure: exam })).toStrictEqual([]);

    expect(
      names(toChosenStructure({ picks: named, structure: exam })).map(([name]) => name),
    ).toStrictEqual(["Russian", "Mathematics", "Chemistry", "Physics"]);
  });
});

describe("an exam whose general part changes by specialty", () => {
  const SPECIALTY = "Especialidade";
  const GENERAL = "Módulo de Conhecimentos Gerais";
  const SPECIFIC = "Módulo de Conhecimentos Específicos";
  const general = (only?: string[]) => ({ group: GENERAL, ...(only && { onlyFor: only }) });
  const specialty = { choiceGroup: SPECIALTY, group: SPECIFIC };

  const tjpb = examStructureSchema.parse({
    formats: enem.formats,
    mock: null,
    rules: [],
    subjects: [
      subject("Língua Portuguesa", 10, general()),
      subject("Ética e Gestão no Serviço Público", 5, general(["Judiciária"])),
      subject("Noções de Informática", 5, general(["Judiciária", "Contabilidade"])),
      subject("Raciocínio Lógico", 5, general(["Contabilidade"])),
      subject("Raciocínio Lógico e Matemático", 10, general(["Banco de Dados"])),
      subject("Judiciária", 40, specialty),
      subject("Contabilidade", 40, specialty),
      subject("Banco de Dados", 40, specialty),
    ],
  });

  const pick = (option: string) => ({
    examChoices: [{ group: SPECIALTY, subjects: [option] }],
    examSubjects: [],
  });

  it("studies only the general subjects the picked specialty sits, and none before a pick", () => {
    expect(
      names(toChosenStructure({ picks: pick("Contabilidade"), structure: tjpb })),
    ).toStrictEqual([
      ["Língua Portuguesa", 10],
      ["Noções de Informática", 5],
      ["Raciocínio Lógico", 5],
      ["Contabilidade", 40],
    ]);

    expect(
      names(toChosenStructure({ picks: { examChoices: [], examSubjects: [] }, structure: tjpb })),
    ).toStrictEqual([["Língua Portuguesa", 10]]);
  });

  it("counts the exam as one candidate sits it", () => {
    const counted = listCountedSubjects(tjpb).map((item) => item.questions ?? 0);

    expect(counted.reduce((sum, count) => sum + count, 0)).toBe(60);
  });

  it("keeps the pick for a learner who studies only the general part", () => {
    const generalPart = { examChoices: pick("Contabilidade").examChoices, examSubjects: [GENERAL] };

    expect(names(toChosenStructure({ picks: generalPart, structure: tjpb }))).toStrictEqual([
      ["Língua Portuguesa", 10],
      ["Noções de Informática", 5],
      ["Raciocínio Lógico", 5],
    ]);

    expect([...listUnchosenSubjects({ picks: generalPart, structure: tjpb })]).toStrictEqual([
      "Ética e Gestão no Serviço Público",
      "Raciocínio Lógico e Matemático",
      "Judiciária",
      "Contabilidade",
      "Banco de Dados",
    ]);

    expect(
      listExamChoiceViews({ picks: { ...generalPart, examChoices: [] }, structure: tjpb }).map(
        (view) => view.group,
      ),
    ).toStrictEqual([SPECIALTY]);
  });

  it("asks a written task on a specialty's general subject only of that specialty", () => {
    const task = {
      description: "Questão discursiva",
      paper: "Prova Discursiva",
      subjects: ["Raciocínio Lógico"],
    };

    const scope = (picks: ExamPicks) => getWritingScope({ picks, structure: tjpb, task });

    expect(scope({ examChoices: [], examSubjects: [] })).toMatchObject({
      available: false,
      missingChoices: [SPECIALTY],
    });

    expect(scope(pick("Contabilidade")).subjects.map(({ name }) => name)).toStrictEqual([
      "Raciocínio Lógico",
    ]);

    expect(scope(pick("Banco de Dados"))).toMatchObject({ available: false, subjects: [] });
  });

  it("says the specialty's general subjects wait for the pick too", () => {
    const [view] = listExamChoiceViews({
      picks: { examChoices: [], examSubjects: [] },
      structure: tjpb,
    });

    expect(view?.leftOut.name).toBe(SPECIALTY);
  });
});

describe(findPartAreas, () => {
  it("names the area of the subject an option's area is counted in, as graphs name them", () => {
    const areas = ["Linguagens", "Língua Inglesa", "Matemática"];

    expect(findPartAreas({ areas, structure: enem })).toStrictEqual(
      new Map([["Língua Inglesa", "Linguagens"]]),
    );

    expect(
      findPartAreas({ areas: ["Língua Inglesa", "Matemática"], structure: enem }),
    ).toStrictEqual(new Map());
  });
});

function paper(day: number, kind: string, name: string) {
  return { day, kind, minutes: 210, name, questions: null };
}

function waitingDays(structure: ExamStructure) {
  return toChosenStructure({ picks: NO_EXAM_PICKS, structure }).mock?.sections.map((section) => [
    section.day,
    section.name,
    section.questions,
  ]);
}

describe("an exam in phases with a language to pick", () => {
  const LANGUAGE = "Idioma adicional";
  const LANGUAGE_PAPER = "Prova escrita de Língua Espanhola ou Língua Francesa";
  const phases = { group: "Segunda Fase", otherGroups: ["Primeira Fase"] };
  const PAPERS = ["Língua Portuguesa", "História do Brasil", "Economia", "Direito"];

  function cacd(objective: { day: number; name: string }[]) {
    return examStructureSchema.parse({
      formats: enem.formats,
      mock: {
        adaptive: false,
        citations: [],
        order: null,
        scoring: { description: "", method: "raw" },
        sections: [
          ...objective.map(({ day, name }) => paper(day, "objective", name)),
          ...PAPERS.map((name, index) => paper(index + 2, "written", `Prova escrita de ${name}`)),
          paper(5, "written", LANGUAGE_PAPER),
        ],
        timeLimitMinutes: null,
        totalQuestions: 240,
      },
      rules: [],
      subjects: [
        ...PAPERS.map((name) => subject(name, null, phases)),
        subject("História Mundial", null, { group: "Primeira Fase" }),
        subject("Língua Espanhola", null, { choiceGroup: LANGUAGE, group: "Segunda Fase" }),
        subject("Língua Francesa", null, { choiceGroup: LANGUAGE, group: "Segunda Fase" }),
      ],
    });
  }

  it("offers Geografia immediately and names the language paper by its picked subject without changing its task", () => {
    const spanishName = "Língua Espanhola";

    const structure = examStructureSchema.parse({
      ...cacd([]),
      mock: {
        ...cacd([]).mock,
        sections: [paper(1, "written", "Geografia"), paper(2, "written", LANGUAGE)],
      },
      subjects: [
        subject("Geografia", null, phases),
        subject(spanishName, null, {
          choiceGroup: LANGUAGE,
          group: "Segunda Fase",
          topics: ["Tradução"],
        }),
        subject("Língua Francesa", null, { choiceGroup: LANGUAGE, group: "Segunda Fase" }),
      ],
    });

    const tasks = listWrittenTasks({ structure });

    expect(
      tasks.map(
        (task) => getWritingScope({ picks: NO_EXAM_PICKS, structure, task }).missingChoices,
      ),
    ).toStrictEqual([[], [LANGUAGE]]);

    expect(listExamChoiceViews({ picks: NO_EXAM_PICKS, structure })).toMatchObject([
      { group: LANGUAGE, section: "Segunda Fase" },
    ]);

    const picks = { examChoices: [{ group: LANGUAGE, subjects: [spanishName] }], examSubjects: [] };
    const chosen = toChosenStructure({ picks, structure });
    const picked = listWrittenTasks({ structure: chosen });

    expect(picked.map((task) => task.section)).toStrictEqual(["Geografia", spanishName]);
    expect(picked.map((task) => task.key)).toStrictEqual(tasks.map((task) => task.key));

    expect(
      picked.map((task) =>
        getWritingScope({ picks, structure, task }).subjects.map((item) => item.topics),
      ),
    ).toStrictEqual([[[]], [["Tradução"]]]);
  });

  const WRITTEN_DAYS = [
    [2, "Prova escrita de Língua Portuguesa", null],
    [3, "Prova escrita de História do Brasil", null],
    [4, "Prova escrita de Economia", null],
    [5, "Prova escrita de Direito", null],
  ];

  it("keeps every day before the language is picked, however the reading names the first phase", () => {
    expect(waitingDays(cacd([{ day: 1, name: "Prova objetiva da Primeira Fase" }]))).toStrictEqual([
      [1, "Prova objetiva da Primeira Fase", 240],
      ...WRITTEN_DAYS,
    ]);

    expect(
      waitingDays(
        cacd([
          { day: 1, name: "Primeiro período da Prova Objetiva" },
          { day: 1, name: "Segundo período da Prova Objetiva" },
        ]),
      ),
    ).toStrictEqual([
      [1, "Primeiro período da Prova Objetiva", 120],
      [1, "Segundo período da Prova Objetiva", 120],
      ...WRITTEN_DAYS,
    ]);
  });

  it("keeps only the phase a learner prepares, even one the reading's sections don't name", () => {
    const structure = cacd([
      { day: 1, name: "Primeiro período da Prova Objetiva" },
      { day: 1, name: "Segundo período da Prova Objetiva" },
    ]);

    const secondPhase = toChosenStructure({
      picks: { examChoices: [], examSubjects: ["Segunda Fase"] },
      structure,
    });

    expect(secondPhase.mock?.sections.map((section) => section.day)).toStrictEqual([2, 3, 4, 5]);
  });
});

function sitting(name: string, extra: object = {}) {
  return { day: 1, kind: "objective", minutes: 60, name, questions: 30, ...extra };
}

function writes(structure: ExamStructure, examSubjects: string[]) {
  return (
    listWrittenTasks({
      structure: toChosenStructure({ picks: { examChoices: [], examSubjects }, structure }),
    }).length > 0
  );
}

describe("the writing of a learner who prepares part of an exam", () => {
  const essay = { citation, description: "Composition", kind: "essay", options: null };

  const exam = (sections: object[], format: object = essay) =>
    examStructureSchema.parse({
      formats: [format],
      mock: {
        adaptive: false,
        citations: [],
        order: null,
        scoring: { description: "", method: "raw" },
        sections,
        timeLimitMinutes: null,
        totalQuestions: null,
      },
      rules: [],
      subjects: [subject("Mathematics", 30), subject("English", 30)],
    });

  const papers = [sitting("Mathematics"), sitting("English")];
  const english = { count: 1, description: "Composition", subjects: ["English"] };
  const written = { kind: "written", questions: null, tasks: [english] };

  it.each([
    ["an essay stated only as a format", exam(papers, { ...essay, sections: ["English"] })],
    ["a written paper of its own", exam([...papers, sitting("Writing", written)])],
    [
      "a paper both subjects share",
      exam([...papers, sitting("Mathematics and English", { ...written })]),
    ],
  ])("follows the subject that writes: %s", (_shape, structure) => {
    expect(writes(structure, ["English"])).toBe(true);
    expect(writes(structure, ["Mathematics"])).toBe(false);
  });

  it("offers no essay when only a phase they don't prepare has one", () => {
    const phased = examStructureSchema.parse({ ...cacdStructure(), formats: [essay] });

    expect(writes(phased, ["Primeira Fase"])).toBe(false);
    expect(writes(phased, ["Economia"])).toBe(true);
  });
});
