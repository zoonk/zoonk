import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { type ExtractionDocument } from "../blueprint-passages";

export const NOTICE = [
  "3.2 O Exame será constituído de quatro provas objetivas e uma redação em Língua Portuguesa. Cada prova objetiva terá 45 (quarenta e cinco) questões de múltipla escolha.",
  "| Aplicação | 8/11 e 15/11/2026 |",
  "14.3 O cálculo das proficiências terá como base a Teoria de Resposta ao Item (TRI).",
  "LINGUAGENS: 1 Língua Portuguesa. 2 Literatura. 3 Língua Estrangeira (Inglês ou Espa-",
  "nhol).",
  "a) Artes. Disponível em: <https://example.com/lista/12>",
  "b) Lei nº 9.099 (artigos 3º ao 19) e",
  "20.1 É permitida a reprodução das questões desde que citada a fonte.",
].join("\n");

export const DOCUMENTS: ExtractionDocument[] = [{ sourceId: "notice", text: NOTICE }];

const COUNT_PASSAGE =
  "Cada prova objetiva terá 45 (quarenta e cinco) questões de múltipla escolha.";

const SCORING_PASSAGE =
  "14.3 O cálculo das proficiências terá como base a Teoria de Resposta ao Item (TRI).";

export function blueprintExtraction(
  overrides: Partial<BlueprintExtraction> = {},
): BlueprintExtraction {
  return {
    choiceGroups: [],
    dates: [
      {
        date: "2026-11-08",
        document: 1,
        kind: "exam",
        label: "1º dia",
        passage: "| Aplicação | 8/11 e 15/11/2026 |",
        startTime: "13:30",
      },
      {
        date: "8/11/2026",
        document: 1,
        kind: "exam",
        label: "Formato errado",
        passage: "| Aplicação | 8/11 e 15/11/2026 |",
        startTime: "1h30",
      },
    ],
    edition: {
      oneDatePerCandidate: false,
      passages: [],
      questionCount: null,
      timeZone: "America/Sao_Paulo",
      year: null,
    },
    formats: [
      {
        count: null,
        countPassage: null,
        description: "Múltipla escolha com cinco alternativas",
        document: 1,
        entry: null,
        kind: "multipleChoice",
        markingPassage: null,
        options: null,
        partialCredit: null,
        passage: COUNT_PASSAGE,
        sections: [],
        select: null,
      },
    ],
    mock: {
      adaptive: false,
      order: null,
      passages: [
        { document: 1, passage: SCORING_PASSAGE },
        { document: 1, passage: COUNT_PASSAGE },
      ],
      scoring: {
        description: "Proficiência pela TRI",
        finalShares: [],
        marking: [],
        method: "itemResponseTheory",
        parts: [],
        relative: false,
        scale: null,
        totalMinimum: null,
        wrongPenalty: null,
      },
      sections: [
        {
          breakAfterMinutes: null,
          day: 1,
          kind: "objective",
          minutes: 330,
          modules: null,
          name: "Linguagens",
          navigation: null,
          passages: [],
          questions: 45,
          tasks: [],
          tools: null,
        },
        {
          breakAfterMinutes: null,
          day: 2,
          kind: "objective",
          minutes: null,
          modules: null,
          name: "Matemática",
          navigation: null,
          passages: [],
          questions: 45,
          tasks: [],
          tools: null,
        },
      ],
      timeLimitMinutes: null,
      totalQuestions: null,
    },
    reusePolicy: {
      document: 1,
      passage: "É permitida a reprodução das questões desde que citada a fonte.",
      pastQuestions: "allowedWithCitation",
    },
    rules: [
      {
        document: 1,
        kind: "other",
        passage: "A redação nota zero elimina o participante.",
        text: "Nota zero na redação elimina.",
      },
    ],
    subjects: [
      {
        choiceGroup: null,
        group: null,
        matrix: [],
        name: "Linguagens",
        onlyFor: [],
        otherGroups: [],
        partOf: null,
        passages: [
          { document: 1, passage: "LINGUAGENS: 1 Língua Portuguesa. 2 Literatura." },
          { document: 1, passage: COUNT_PASSAGE },
        ],
        questions: 45,
        shortName: "Linguagens",
        topicHeadings: [],
        topics: ["Língua Portuguesa", "Língua Estrangeira (Inglês ou Espanhol)", "Gramática"],
        weight: 0.25,
      },
      {
        choiceGroup: null,
        group: null,
        matrix: [],
        name: "Matemática",
        onlyFor: [],
        otherGroups: [],
        partOf: null,
        passages: [{ document: 2, passage: "Cada prova objetiva terá 45 questões." }],
        questions: 45,
        shortName: "Matemática",
        topicHeadings: [],
        topics: [],
        weight: null,
      },
    ],
    testedLanguage: null,
    topicFrequency: [],
    ...overrides,
  };
}
