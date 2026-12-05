import { type PartNumbersFinding } from "@zoonk/ai/tasks/research/find-part-numbers";
import { describe, expect, it } from "vitest";
import { type BlueprintContent, type ScoredPart } from "./blueprint-contract";
import { applyPartNumbers, listPartPairs } from "./part-numbers";

type Subject = BlueprintContent["structure"]["subjects"][number];

const TYT = "Temel Yeterlilik Testi (TYT)";
const AYT = "Alan Yeterlilik Testleri (AYT)";

const YKS_TABLES = [
  "Tablo 1A TYT’deki Testler ve Soru Sayıları",
  "| Testler | Soru Sayısı |",
  "| Fen Bilimleri Testi | Fizik | 7 |",
  "| Fen Bilimleri Testi | Kimya | 7 |",
  "| Fen Bilimleri Testi | Biyoloji | 6 |",
  "Tablo 1B AYT’deki Testler ve Soru Sayıları",
  "| Testler | Soru Sayısı |",
  "| Fen Bilimleri Testi | Fizik | 14 |",
  "| Fen Bilimleri Testi | Kimya | 13 |",
  "| Fen Bilimleri Testi | Biyoloji | 13 |",
].join("\n");

function subject({
  group,
  name,
  otherGroups,
  questions = null,
}: {
  group: string;
  name: string;
  otherGroups?: string[];
  questions?: number | null;
}): Subject {
  return {
    citation: { passage: name, sourceId: "guide" },
    group,
    name,
    ...(otherGroups && { otherGroups }),
    questions,
    topics: [],
    weight: null,
  };
}

function scoredPart(name: string, qualifying = false): ScoredPart {
  return {
    citation: { passage: name, sourceId: "guide" },
    maxPoints: null,
    minimum: null,
    name,
    qualifying,
    questions: null,
  };
}

function content({
  parts = [],
  subjects,
}: {
  parts?: ScoredPart[];
  subjects: Subject[];
}): BlueprintContent {
  return {
    edition: {
      check: null,
      citations: [],
      dates: [],
      noticeUrl: null,
      questionCount: null,
      sourceHash: "hash",
      timeZone: null,
      year: null,
    },
    structure: {
      formats: [],
      mock: {
        adaptive: false,
        citations: [],
        order: null,
        scoring: { description: "", method: "raw", parts },
        sections: [],
        timeLimitMinutes: null,
        totalQuestions: null,
      },
      rules: [],
      subjects,
    },
    topicFrequency: [],
  };
}

const YKS = content({
  subjects: ["Fizik", "Kimya", "Biyoloji"].map((name) =>
    subject({ group: TYT, name, otherGroups: [AYT] }),
  ),
});

function finding(
  pair: number,
  numbers: Partial<Pick<PartNumbersFinding, "maxPoints" | "questions">>,
): PartNumbersFinding {
  return { maxPoints: null, pair, questions: null, ...numbers };
}

function stated(passage: string, value: number) {
  return { document: 1, passage, value };
}

function partNumbersOf(result: BlueprintContent) {
  return Object.fromEntries(
    result.structure.subjects.map((item) => [item.name, item.partNumbers ?? null]),
  );
}

describe(listPartPairs, () => {
  it("asks each subject in each counted part when it sits in two or more", () => {
    expect(listPartPairs(YKS)).toStrictEqual([
      { part: TYT, subject: "Fizik" },
      { part: AYT, subject: "Fizik" },
      { part: TYT, subject: "Kimya" },
      { part: AYT, subject: "Kimya" },
      { part: TYT, subject: "Biyoloji" },
      { part: AYT, subject: "Biyoloji" },
    ]);
  });

  it("asks nothing of a subject in one part, a qualifying part or its own test", () => {
    const exam = content({
      parts: [scoredPart("Primeira Fase", true), scoredPart("Redação")],
      subjects: [
        subject({ group: "Segunda Fase", name: "História", otherGroups: ["Primeira Fase"] }),
        subject({ group: "Segunda Fase", name: "Geografia" }),
        subject({ group: "Segunda Fase", name: "Redação", otherGroups: ["Terceira Fase"] }),
      ],
    });

    expect(listPartPairs(exam)).toStrictEqual([]);
  });
});

describe(applyPartNumbers, () => {
  const documents = [{ sourceId: "guide", text: YKS_TABLES }];

  it("keeps a count its own part's table states beside the subject", () => {
    const result = applyPartNumbers({
      content: YKS,
      documents,
      findings: [finding(2, { questions: stated("| Fizik | 14 |", 14) })],
    });

    expect(partNumbersOf(result).Fizik).toStrictEqual([
      {
        citation: { passage: "| Fizik | 14 |", sourceId: "guide" },
        maxPoints: null,
        part: AYT,
        questions: 14,
      },
    ]);
  });

  it("rejects a count the other paper's table states", () => {
    const result = applyPartNumbers({
      content: YKS,
      documents,
      findings: [finding(4, { questions: stated("| Kimya | 7 |", 7) })],
    });

    expect(partNumbersOf(result).Kimya).toBeNull();
  });

  it("rejects a count beside another subject", () => {
    const result = applyPartNumbers({
      content: YKS,
      documents,
      findings: [finding(6, { questions: stated("| Fizik | 14 |", 14) })],
    });

    expect(partNumbersOf(result).Biyoloji).toBeNull();
  });

  it("rejects a passage the document doesn't hold", () => {
    const result = applyPartNumbers({
      content: YKS,
      documents,
      findings: [finding(2, { questions: stated("| Fizik | 15 |", 15) })],
    });

    expect(partNumbersOf(result).Fizik).toBeNull();
  });

  it("keeps only the points in the part the subject's questions already count", () => {
    const line = "Paper 1 – Physics: 20 questions, 40,00 points";

    const exam = content({
      subjects: [
        subject({ group: "Paper 1", name: "Physics", otherGroups: ["Paper 2"], questions: 20 }),
      ],
    });

    const result = applyPartNumbers({
      content: exam,
      documents: [{ sourceId: "guide", text: `${line}\nPaper 2 – Physics: 10 essays` }],
      findings: [finding(1, { maxPoints: stated(line, 40), questions: stated(line, 20) })],
    });

    expect(partNumbersOf(result).Physics).toStrictEqual([
      {
        citation: { passage: line, sourceId: "guide" },
        maxPoints: 40,
        part: "Paper 1",
        questions: null,
      },
    ]);
  });

  it("reads a count written before the subject, under its part's heading", () => {
    const first = "Prova de Conhecimentos Gerais (1ª fase)";
    const second = "Prova de Conhecimentos Específicos e Redação (2ª fase)";
    const shared = "1º dia: 24 questões contemplando as áreas de Ciências Humanas e Matemática.";
    const line = "2º dia: 12 questões contemplando a área de Linguagens e Redação.";

    const exam = content({
      parts: [scoredPart("Redação")],
      subjects: [
        ...["Linguagens", "Ciências Humanas", "Matemática"].map((name) =>
          subject({ group: first, name, otherGroups: [second] }),
        ),
        subject({ group: second, name: "Redação" }),
      ],
    });

    const notice = [
      "1ª FASE: PROVA DE CONHECIMENTOS GERAIS",
      "90 questões objetivas.",
      "2ª FASE: PROVA DE CONHECIMENTOS ESPECÍFICOS E REDAÇÃO",
      "Constará de 36 questões discursivas e uma redação.",
      shared,
      line,
    ].join("\n");

    const result = applyPartNumbers({
      content: exam,
      documents: [{ sourceId: "manual", text: notice }],
      findings: [
        finding(2, { questions: stated(line, 12) }),
        finding(4, { questions: stated(shared, 24) }),
        finding(6, { questions: stated("12 questões contemplando a área de Linguagens", 12) }),
      ],
    });

    expect(partNumbersOf(result)).toStrictEqual({
      "Ciências Humanas": null,
      Linguagens: [
        {
          citation: { passage: line, sourceId: "manual" },
          maxPoints: null,
          part: second,
          questions: 12,
        },
      ],
      Matemática: null,
      Redação: null,
    });
  });

  it("stores nothing for a part whose only number is the questions it already counts", () => {
    const result = applyPartNumbers({
      content: YKS,
      documents,
      findings: [finding(1, { questions: stated("| Fizik | 7 |", 7) })],
    });

    expect(partNumbersOf(result).Fizik).toBeNull();
  });
});
