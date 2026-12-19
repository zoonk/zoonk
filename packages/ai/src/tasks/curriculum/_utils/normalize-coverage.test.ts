import { describe, expect, it } from "vitest";
import { normalizeCoverage, normalizeExamWeights, normalizePlacements } from "./normalize-coverage";

const references = [
  {
    text: "Unidade 1: Razão e proporção.\nUnidade 2: Porcentagem e juros compostos.\nBibliografia: livro-texto.",
    title: "Matriz de Matemática",
  },
  { text: "Topic 4 - Reading box plots and histograms", title: "Statistics syllabus" },
];

const graphSkills = [
  { examWeight: 2, key: "ratios", name: "Resolver problemas de razão e proporção" },
  { examWeight: 4, key: "percent", name: "Calcular porcentagens" },
];

function missing(overrides: Partial<Parameters<typeof normalizeCoverage>[0]["missing"][number]>) {
  return {
    area: "",
    description: "Uma ideia.",
    estimatedLessons: 6.4,
    examWeight: 3,
    name: "Calcular juros compostos",
    prerequisites: [],
    syllabusLine: "Porcentagem e juros compostos",
    topics: [],
    ...overrides,
  };
}

describe(normalizeCoverage, () => {
  it("keeps a gap whose quoted line is in a reference, names that reference and rounds its size", () => {
    const result = normalizeCoverage({
      exam: false,
      graphSkills,
      missing: [missing({ prerequisites: ["percent", "invented", "percent"] })],
      references,
    });

    expect(result).toStrictEqual([
      {
        area: null,
        description: "Uma ideia.",
        estimatedLessons: 6,
        examWeight: null,
        name: "Calcular juros compostos",
        prerequisites: ["percent"],
        reference: "Matriz de Matemática",
        syllabusLine: "Porcentagem e juros compostos",
        topics: [],
      },
    ]);
  });

  it("matches quotes regardless of case, accents and punctuation", () => {
    const result = normalizeCoverage({
      exam: false,
      graphSkills,
      missing: [
        missing({ name: "Read box plots", syllabusLine: "reading box plots, and histograms" }),
      ],
      references,
    });

    expect(result.map((skill) => skill.reference)).toStrictEqual(["Statistics syllabus"]);
  });

  it("drops gaps with a made-up quote, a name already in the graph or a repeated name, and writes the rest as plain lines", () => {
    const result = normalizeCoverage({
      exam: false,
      graphSkills,
      missing: [
        missing({ syllabusLine: "Unidade 9: Trigonometria" }),
        missing({ name: "calcular PORCENTAGENS" }),
        missing({ name: "Calcular as porcentagens" }),
        missing({
          description: "Juros sobre juros — o montante **cresce.",
          name: "Calcular _juros_ — compostos",
        }),
        missing({ name: "Calcular os juros compostos " }),
      ],
      references,
    });

    expect(result.map((skill) => [skill.name, skill.description])).toStrictEqual([
      ["Calcular juros, compostos", "Juros sobre juros, o montante cresce."],
    ]);
  });

  it("keeps an exam's new skill weight as a whole number from 1 to 5", () => {
    const result = normalizeCoverage({
      exam: true,
      graphSkills,
      missing: [
        missing({ examWeight: 3.6 }),
        missing({
          examWeight: 9,
          name: "Ler boxplots",
          syllabusLine: "Reading box plots and histograms",
        }),
        missing({
          examWeight: null,
          name: "Usar a regra de três",
          syllabusLine: "Razão e proporção",
        }),
      ],
      references,
    });

    expect(result.map((skill) => skill.examWeight)).toStrictEqual([4, 5, null]);
  });
});

describe(normalizeExamWeights, () => {
  it("keeps one change per graph skill, as a whole number from 1 to 5, only when the weight moves", () => {
    const result = normalizeExamWeights({
      changes: [
        { examWeight: 5.2, key: "ratios" },
        { examWeight: 1, key: "ratios" },
        { examWeight: 4, key: "percent" },
        { examWeight: 0, key: "invented" },
      ],
      exam: true,
      graphSkills,
    });

    expect(result).toStrictEqual([{ examWeight: 5, key: "ratios" }]);
  });

  it("weighs nothing outside exams", () => {
    expect(
      normalizeExamWeights({
        changes: [{ examWeight: 5, key: "ratios" }],
        exam: false,
        graphSkills,
      }),
    ).toStrictEqual([]);
  });
});

const outline = {
  name: "Concurso da Câmara",
  notes: [],
  subjects: [
    {
      group: null,
      name: "Língua Portuguesa",
      questions: null,
      topics: ["Domínio da ortografia", "Emprego do sinal indicativo de crase"],
      weight: null,
    },
    {
      group: null,
      name: "Ciência Política",
      questions: null,
      topics: ["Regimes políticos", "Sistemas eleitorais"],
      weight: null,
    },
  ],
  topicFrequency: [],
};

describe("an exam's notice", () => {
  it.each(["S1.1", "S1.1 1 Crimes de falsidade documental"])(
    "keeps the model's missing skill when its source is %s",
    (syllabusLine) => {
      const topic = "1 Crimes de falsidade documental";

      const result = normalizeCoverage({
        exam: true,
        graphSkills: [{ key: "documents", name: "Reconhecer documentos públicos" }],
        missing: [
          missing({
            area: "Direito Penal",
            description: "Reconhecer os crimes de falsidade documental.",
            examWeight: 4,
            name: "Identificar crimes de falsidade documental",
            prerequisites: ["documents"],
            syllabusLine,
            topics: ["S1.1"],
          }),
        ],
        outline: {
          name: "Concurso PC-SP, Escrivão",
          notes: [],
          subjects: [
            { group: null, name: "Direito Penal", questions: 10, topics: [topic], weight: null },
          ],
          topicFrequency: [],
        },
        references: [],
      });

      expect(result).toStrictEqual([
        {
          area: "Direito Penal",
          description: "Reconhecer os crimes de falsidade documental.",
          estimatedLessons: 6,
          examWeight: 4,
          name: "Identificar crimes de falsidade documental",
          prerequisites: ["documents"],
          reference: "Concurso PC-SP, Escrivão",
          syllabusLine: topic,
          topics: [topic],
        },
      ]);
    },
  );

  it("keeps a gap quoting a notice topic by its id, in the notice's subject and words", () => {
    const result = normalizeCoverage({
      exam: true,
      graphSkills,
      missing: [
        missing({
          area: "Política",
          name: "Comparar sistemas eleitorais",
          syllabusLine: "S2.2",
          topics: ["S2.2", "S2.1"],
        }),
        missing({ name: "Inventar um tópico", syllabusLine: "S7.1" }),
      ],
      outline,
      references: [],
    });

    expect(
      result.map(({ area, name, reference, syllabusLine, topics }) => ({
        area,
        name,
        reference,
        syllabusLine,
        topics,
      })),
    ).toStrictEqual([
      {
        area: "Ciência Política",
        name: "Comparar sistemas eleitorais",
        reference: "Concurso da Câmara",
        syllabusLine: "Sistemas eleitorais",
        topics: ["Regimes políticos", "Sistemas eleitorais"],
      },
    ]);
  });

  it("places skills in the notice's subjects and topics, only where they move", () => {
    const skills = [
      {
        area: "Língua Portuguesa",
        key: "spelling",
        name: "Escrever",
        topics: ["Domínio da ortografia"],
      },
      { area: null, key: "regimes", name: "Comparar regimes", topics: [] },
    ];

    const result = normalizePlacements({
      graphSkills: skills,
      outline,
      placements: [
        { area: "Língua Portuguesa", key: "spelling", topics: ["S1.1"] },
        { area: "Ciência Política", key: "regimes", topics: ["S2.1"] },
        { area: "Ciência Política", key: "invented", topics: ["S2.2"] },
        { area: "Língua Portuguesa", key: "spelling", topics: ["S1.1", "S1.2"] },
      ],
    });

    expect(result).toStrictEqual([
      { area: "Ciência Política", key: "regimes", topics: ["Regimes políticos"] },
      {
        area: "Língua Portuguesa",
        key: "spelling",
        topics: ["Domínio da ortografia", "Emprego do sinal indicativo de crase"],
      },
    ]);

    expect(normalizePlacements({ graphSkills: skills, placements: result })).toStrictEqual([]);
  });

  it("keeps a skill in its notice subject when a placement moves it to another's topic", () => {
    const result = normalizePlacements({
      graphSkills: [
        {
          area: "Língua Portuguesa",
          key: "spelling",
          name: "Escrever",
          topics: ["Domínio da ortografia"],
        },
      ],
      outline,
      placements: [{ area: "Ciência Política", key: "spelling", topics: ["S2.1"] }],
    });

    expect(result).toStrictEqual([]);
  });

  it("moves a skill in a notice subject to the written part it practices", () => {
    const result = normalizePlacements({
      graphSkills: [
        { area: "Língua Portuguesa", key: "essay", name: "Escrever uma redação", topics: [] },
      ],
      outline: {
        ...outline,
        writtenTasks: [{ description: "Redação em prosa", section: "Redação", subjects: [] }],
      },
      placements: [{ area: "Redação", key: "essay", topics: [] }],
    });

    expect(result).toStrictEqual([{ area: "Redação", key: "essay", topics: [] }]);
  });

  it("moves skills whose area is a subject's short name to that subject", () => {
    const ethics = {
      group: null,
      name: "Estatuto da Advocacia e da OAB e Código de Ética e Disciplina da OAB",
      questions: 8,
      shortName: "Ética Profissional",
      topics: [],
      weight: null,
    };

    const result = normalizePlacements({
      graphSkills: [
        { area: "Ética Profissional", key: "fees", name: "Aplicar regras de honorários" },
        { area: "Língua Portuguesa", key: "spelling", name: "Escrever" },
        { area: "Estratégia de prova", key: "blanks", name: "Deixar em branco" },
      ],
      outline: { ...outline, subjects: [...outline.subjects, ethics] },
      placements: [],
    });

    expect(result).toStrictEqual([{ area: ethics.name, key: "fees", topics: [] }]);
  });
});
