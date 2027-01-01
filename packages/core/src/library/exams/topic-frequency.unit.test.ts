import { describe, expect, it } from "vitest";
import { blueprintStructure } from "./_test-utils/exam-structure";
import { type ExamStructure, type TopicFrequency } from "./blueprint-contract";
import { listSubjectsToLookUp, listTopicLevels } from "./topic-frequency";

const citation = { passage: "…", sourceId: "notice" };
const NOW = new Date("2026-10-07T12:00:00.000Z");

const NATUREZA = "Ciências da Natureza e suas Tecnologias";
const HUMANAS = "Ciências Humanas e suas Tecnologias";

function subject(name: string, shortName: string, topics: string[]) {
  return { citation, group: null, name, questions: 45, shortName, topics, weight: null };
}

const enem: ExamStructure = blueprintStructure({
  formats: [{ citation, description: "Cinco opções", kind: "multipleChoice", options: 5 }],
  subjects: [
    subject(NATUREZA, "Ciências da Natureza", [
      "Moléculas, células e tecidos",
      "Hereditariedade e diversidade da vida",
      "Ecologia e ciências ambientais",
      "A Mecânica e o funcionamento do Universo",
    ]),
    subject(HUMANAS, "Ciências Humanas", [
      "Diversidade cultural, conflitos e vida em sociedade",
      "Formas de organização social, movimentos sociais, pensamento político e ação do Estado",
      "Características e transformações das estruturas produtivas",
      "Representação espacial",
    ]),
  ],
});

const papers: TopicFrequency = [
  {
    appearances: null,
    basis: "O tema de Biologia mais cobrado.",
    citation,
    level: "high",
    subject: "Ciências da Natureza",
    topic: "Ecologia",
  },
  {
    appearances: null,
    basis: "Presença regular em Física.",
    citation,
    level: "medium",
    subject: "Ciências da Natureza",
    topic: "Eletricidade",
  },
];

const looked: ExamStructure = {
  ...enem,
  pastTopicFrequency: {
    boardCheckedAt: "2026-10-07T10:00:00.000Z",
    checkedAt: "2026-10-07T10:00:00.000Z",
    subjects: [
      {
        basis: "questões de 2009 a 2024",
        name: NATUREZA,
        source: { title: "Assuntos que mais caem", url: "https://example.com/enem-natureza" },
        topics: [
          { appearances: 40, level: "high", topic: "Hereditariedade e diversidade da vida" },
          { appearances: 8, level: "low", topic: "A Mecânica e o funcionamento do Universo" },
          { appearances: 70, level: "medium", topic: "Ecologia e ciências ambientais" },
        ],
      },
    ],
  },
};

function lookedUpEmpty(checkedAt: string): ExamStructure {
  return { ...enem, pastTopicFrequency: { boardCheckedAt: checkedAt, checkedAt, subjects: [] } };
}

describe(listTopicLevels, () => {
  it("puts what past papers say on the notice's own topics, and leaves out what matches none", () => {
    expect(listTopicLevels({ structure: enem, topicFrequency: papers })).toStrictEqual([
      { level: "high", subject: NATUREZA, topic: "Ecologia e ciências ambientais" },
    ]);
  });

  it("puts a topic's usual name on the notice topic that words it otherwise, only when one does", () => {
    const physicsAndChemistry: ExamStructure = {
      ...enem,
      subjects: [
        subject(NATUREZA, "Ciências da Natureza", [
          "Fenômenos Elétricos e Magnéticos",
          "O calor e os fenômenos térmicos",
          "Transformações Químicas",
          "Energias Químicas no Cotidiano",
          "Compostos de Carbono",
        ]),
      ],
    };

    const usualNames = ["Eletricidade", "Química orgânica", "Fenômenos"].map((topic) => ({
      ...papers[0],
      level: "high" as const,
      topic,
    }));

    expect(
      listTopicLevels({
        structure: physicsAndChemistry,
        topicFrequency: usualNames as TopicFrequency,
      }),
    ).toStrictEqual([
      { level: "high", subject: NATUREZA, topic: "Fenômenos Elétricos e Magnéticos" },
    ]);
  });

  it("fills the topics past papers don't rate from the lookup, past papers first", () => {
    expect(listTopicLevels({ structure: looked, topicFrequency: papers })).toStrictEqual([
      { level: "high", subject: NATUREZA, topic: "Ecologia e ciências ambientais" },
      { level: "high", subject: NATUREZA, topic: "Hereditariedade e diversidade da vida" },
      { level: "low", subject: NATUREZA, topic: "A Mecânica e o funcionamento do Universo" },
    ]);
  });
});

function namesDue(structure: ExamStructure, now = NOW, topicFrequency: TopicFrequency = []) {
  const { board, own } = listSubjectsToLookUp({ now, structure, topicFrequency });
  return { board: board.map(({ name }) => name), own: own.map(({ name }) => name) };
}

const NONE = { board: [], own: [] };
const BOTH = { board: [NATUREZA, HUMANAS], own: [NATUREZA, HUMANAS] };
const LEFT = { board: [HUMANAS], own: [HUMANAS] };

describe(listSubjectsToLookUp, () => {
  it("looks a subject's topics up once, when past papers rate few of them", () => {
    expect(namesDue(enem, NOW, papers)).toStrictEqual(BOTH);
    expect(namesDue(looked)).toStrictEqual(NONE);
  });

  it("tries again a month later for the subjects a lookup didn't find", () => {
    expect(namesDue(looked, new Date("2026-11-20T12:00:00.000Z"))).toStrictEqual(LEFT);
  });

  it("tries again a month after a lookup that found nothing", () => {
    expect(namesDue(lookedUpEmpty("2026-09-20T00:00:00.000Z"))).toStrictEqual(NONE);
    expect(namesDue(lookedUpEmpty("2026-08-20T00:00:00.000Z"))).toStrictEqual(BOTH);
  });

  it("asks what the board asks elsewhere at once for an exam whose own papers were just looked up", () => {
    const { boardCheckedAt: _never, ...own } = looked.pastTopicFrequency!;

    expect(namesDue({ ...looked, pastTopicFrequency: own })).toStrictEqual({
      board: [HUMANAS],
      own: [],
    });
  });

  it("leaves subjects with a few topics alone", () => {
    const small: ExamStructure = {
      ...enem,
      subjects: [subject("Redação", "Redação", ["Texto dissertativo-argumentativo"])],
    };

    expect(namesDue(small)).toStrictEqual(NONE);
  });
});
