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

function stated(passage: string, value: number, label = "") {
  return { document: 1, label, passage, value };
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

  it("asks a subject whose own scored entry is only its minimum", () => {
    const exam = content({
      parts: [{ ...scoredPart("Physics"), minimum: { unit: "points", value: 5 }, questions: 10 }],
      subjects: [
        subject({ group: "P1", name: "Physics", otherGroups: ["P2"], questions: 10 }),
        subject({ group: "P1", name: "Chemistry", otherGroups: ["P2"], questions: 10 }),
      ],
    });

    expect(listPartPairs(exam)).toStrictEqual([
      { part: "P1", subject: "Physics" },
      { part: "P2", subject: "Physics" },
      { part: "P1", subject: "Chemistry" },
      { part: "P2", subject: "Chemistry" },
    ]);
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

  it("keeps the questions and points of the part the subject's questions count", () => {
    const line = "Paper 1 – Physics: 20 questions, 40,00 points";

    const exam = content({
      subjects: [
        subject({ group: "Paper 1", name: "Physics", otherGroups: ["Paper 2"], questions: 20 }),
      ],
    });

    const result = applyPartNumbers({
      content: exam,
      documents: [{ sourceId: "guide", text: `${line}\nPaper 2 – Physics: 10 essays` }],
      findings: [
        finding(1, {
          maxPoints: stated(line, 40, "points"),
          questions: stated(line, 20, "questions"),
        }),
      ],
    });

    expect(partNumbersOf(result).Physics).toStrictEqual([
      {
        citation: { passage: line, sourceId: "guide" },
        maxPoints: 40,
        part: "Paper 1",
        questions: 20,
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

  it("keeps each part's count, the part the subject's questions count included", () => {
    const result = applyPartNumbers({
      content: YKS,
      documents,
      findings: [
        finding(1, { questions: stated("| Fizik | 7 |", 7) }),
        finding(2, { questions: stated("| Fizik | 14 |", 14) }),
      ],
    });

    expect(partNumbersOf(result).Fizik).toStrictEqual([
      {
        citation: { passage: "| Fizik | 7 |", sourceId: "guide" },
        maxPoints: null,
        part: TYT,
        questions: 7,
      },
      {
        citation: { passage: "| Fizik | 14 |", sourceId: "guide" },
        maxPoints: null,
        part: AYT,
        questions: 14,
      },
    ]);
  });
});

const UNESP_FIRST = "Prova de Conhecimentos Gerais (1ª fase)";
const UNESP_SECOND = "Prova de Conhecimentos Específicos e Redação (2ª fase)";

/** Pages 9–10 of the Vestibular Unesp 2026 manual, as its PDF text reads. */
const UNESP_MANUAL = [
  "1ª FASE: PROVA DE CONHECIMENTOS GERAIS",
  "Constará de 90 questões objetivas, sob a forma de teste de múltipla escolha, com 5 alternativas cada, contemplando cada uma das seguintes áreas especificadas na Base Nacional Comum Curricular (BNCC) para o Ensino Médio:",
  "Linguagens e suas tecnologias: elementos de língua portuguesa e literatura, língua inglesa, educação física e arte;",
  "Ciências Humanas e Sociais Aplicadas: elementos de história, geografia, filosofia e sociologia;",
  "Ciências da Natureza e suas tecnologias: elementos de biologia, química e física; e",
  "Matemática e suas tecnologias.",
  "A prova poderá conter questões interdisciplinares. Duração: 5 horas.2ª FASE: PROVA DE CONHECIMENTOS ESPECÍFICOS E REDAÇÃO",
  "Constará de 36 questões discursivas e uma redação em gênero dissertativo, contemplando cada uma das seguintes áreas especificadas na Base Nacional Comum Curricular (BNCC) para o Ensino Médio e será realizada em dois dias:",
  "1º dia: 24 questões contemplando as áreas de Ciências Humanas e Sociais Aplicadas (elementos de história, geografia, filosofia e sociologia); Ciências da Natureza e suas tecnologias (elementos de biologia, química e física) e Matemática e suas tecnologias.",
  "2º dia: 12 questões contemplando a área de Linguagens e suas tecnologias (elementos de língua portuguesa e literatura, língua inglesa, educação física e arte) e Redação. Duração: 5 horas.",
].join("\n");

function area(name: string, shortName: string): Subject {
  return { ...subject({ group: UNESP_FIRST, name, otherGroups: [UNESP_SECOND] }), shortName };
}

const UNESP = content({
  parts: [scoredPart("Redação")],
  subjects: [
    area("Linguagens e suas Tecnologias", "Linguagens"),
    area("Ciências Humanas e Sociais Aplicadas", "Ciências Humanas"),
    area("Ciências da Natureza e suas Tecnologias", "Ciências da Natureza"),
    area("Matemática e suas Tecnologias", "Matemática"),
    subject({ group: UNESP_SECOND, name: "Redação" }),
  ],
});

describe("a count several subjects share", () => {
  const documents = [{ sourceId: "manual", text: UNESP_MANUAL }];

  it("gives it to none of them when the quote stops before the others", () => {
    const cropped =
      "1º dia: 24 questões contemplando as áreas de Ciências Humanas e Sociais Aplicadas";

    const result = applyPartNumbers({
      content: UNESP,
      documents,
      findings: [finding(4, { questions: stated(cropped, 24, "questões") })],
    });

    expect(partNumbersOf(result)["Ciências Humanas e Sociais Aplicadas"]).toBeNull();
  });

  it("gives it to the last subject of a list it follows", () => {
    const line = "Paper 2 – Physics and Chemistry: 24 questions";

    const exam = content({
      subjects: ["Physics", "Chemistry"].map((name) =>
        subject({ group: "Paper 1", name, otherGroups: ["Paper 2"] }),
      ),
    });

    const result = applyPartNumbers({
      content: exam,
      documents: [{ sourceId: "guide", text: line }],
      findings: [finding(4, { questions: stated("Chemistry: 24 questions", 24, "questions") })],
    });

    expect(partNumbersOf(result).Chemistry).toBeNull();
  });

  it("gives no one a count shared with a subject that sits only in that part", () => {
    const exam = content({
      subjects: [
        subject({ group: "Paper 1", name: "Physics", otherGroups: ["Paper 2"] }),
        subject({ group: "Paper 2", name: "Chemistry" }),
      ],
    });

    const result = applyPartNumbers({
      content: exam,
      documents: [
        { sourceId: "guide", text: "Paper 2\n24 questions covering Physics and Chemistry" },
      ],
      findings: [
        finding(1, { questions: stated("24 questions covering Physics", 24, "questions") }),
      ],
    });

    expect(partNumbersOf(result).Physics).toBeNull();
  });

  it("still keeps a count a subject shares only with a test scored on its own", () => {
    const line =
      "2º dia: 12 questões contemplando a área de Linguagens e suas tecnologias (elementos de língua portuguesa e literatura, língua inglesa, educação física e arte) e Redação.";

    const result = applyPartNumbers({
      content: UNESP,
      documents,
      findings: [finding(2, { questions: stated(line, 12, "questões") })],
    });

    expect(partNumbersOf(result)["Linguagens e suas Tecnologias"]).toStrictEqual([
      {
        citation: { passage: line, sourceId: "manual" },
        maxPoints: null,
        part: UNESP_SECOND,
        questions: 12,
      },
    ]);
  });
});

describe("a number's column and label", () => {
  const exam = content({
    subjects: [subject({ group: "Paper 1", name: "Humanas", otherGroups: ["Paper 2"] })],
  });

  const table = ["| Subject | Paper 1 | Paper 2 |", "| Humanas | 7 | 14 |"].join("\n");
  const row = "| Humanas | 7 | 14 |";

  function read(text: string, findings: PartNumbersFinding[]) {
    return partNumbersOf(
      applyPartNumbers({ content: exam, documents: [{ sourceId: "guide", text }], findings }),
    ).Humanas;
  }

  it("reads each paper's count from that paper's column", () => {
    expect(
      read(table, [
        finding(1, { questions: stated(row, 7) }),
        finding(2, { questions: stated(row, 14) }),
      ]),
    ).toStrictEqual([
      {
        citation: { passage: row, sourceId: "guide" },
        maxPoints: null,
        part: "Paper 1",
        questions: 7,
      },
      {
        citation: { passage: row, sourceId: "guide" },
        maxPoints: null,
        part: "Paper 2",
        questions: 14,
      },
    ]);
  });

  it("reads a paper's column under a Markdown table's separator row", () => {
    const markdown = ["| Subject | Paper 1 | Paper 2 |", "| --- | --- | --- |", row].join("\n");

    expect(read(markdown, [finding(2, { questions: stated(row, 14) })])).toStrictEqual([
      {
        citation: { passage: row, sourceId: "guide" },
        maxPoints: null,
        part: "Paper 2",
        questions: 14,
      },
    ]);
  });

  it("reads a paper's column past another row whose cells carry units", () => {
    const sciences = content({
      subjects: ["Physics", "Chemistry"].map((name) =>
        subject({ group: "Paper 1", name, otherGroups: ["Paper 2"] }),
      ),
    });

    const chemistry = "| Chemistry | 8 questions | 16 questions |";

    const text = [
      "| Subject | Paper 1 | Paper 2 |",
      "| Physics | 7 questions | 14 questions |",
      chemistry,
    ].join("\n");

    const result = applyPartNumbers({
      content: sciences,
      documents: [{ sourceId: "guide", text }],
      findings: [finding(4, { questions: stated(chemistry, 16) })],
    });

    expect(partNumbersOf(result).Chemistry).toStrictEqual([
      {
        citation: { passage: chemistry, sourceId: "guide" },
        maxPoints: null,
        part: "Paper 2",
        questions: 16,
      },
    ]);
  });

  it("rejects a count from another paper's column", () => {
    expect(read(table, [finding(2, { questions: stated(row, 7) })])).toBeNull();
  });

  it("rejects a count from a column that names no paper when the header names papers", () => {
    const totals = ["| Subject | Paper 1 | Paper 2 | Total |", "| Humanas | 7 | 14 | 21 |"].join(
      "\n",
    );

    expect(
      read(totals, [finding(2, { questions: stated("| Humanas | 7 | 14 | 21 |", 21) })]),
    ).toBeNull();
  });

  it("rejects a count when the heading names both papers and the row can't tell them apart", () => {
    const text = ["Subject Paper 1 Paper 2", "Humanas 7 14"].join("\n");

    expect(read(text, [finding(2, { questions: stated("Humanas 7 14", 7) })])).toBeNull();
  });

  it("reads questions and points by the label beside each number", () => {
    const line = "Paper 2 – Humanas: 4 questions worth 40 marks";

    expect(
      read(line, [
        finding(2, {
          maxPoints: stated(line, 40, "marks"),
          questions: stated(line, 4, "questions"),
        }),
      ]),
    ).toStrictEqual([
      {
        citation: { passage: line, sourceId: "guide" },
        maxPoints: 40,
        part: "Paper 2",
        questions: 4,
      },
    ]);
  });

  it("rejects a number whose label says it counts something else", () => {
    const line = "Paper 2 – Humanas: 4 questions worth 40 marks";

    expect(read(line, [finding(2, { questions: stated(line, 40, "questions") })])).toBeNull();
  });

  it("reads the label from the column's heading", () => {
    const text = ["Paper 2", "| Subject | Questions | Marks |", "| Humanas | 4 | 40 |"].join("\n");
    const marks = "| Humanas | 4 | 40 |";

    expect(read(text, [finding(2, { questions: stated(marks, 40, "Questions") })])).toBeNull();

    expect(
      read(text, [
        finding(2, {
          maxPoints: stated(marks, 40, "Marks"),
          questions: stated(marks, 4, "Questions"),
        }),
      ]),
    ).toStrictEqual([
      {
        citation: { passage: marks, sourceId: "guide" },
        maxPoints: 40,
        part: "Paper 2",
        questions: 4,
      },
    ]);
  });
});

describe("a number the quote cuts short", () => {
  const exam = content({
    subjects: [subject({ group: "Paper 1", name: "Humanas", otherGroups: ["Paper 2"] })],
  });

  function read(text: string, findings: PartNumbersFinding[]) {
    return partNumbersOf(
      applyPartNumbers({ content: exam, documents: [{ sourceId: "guide", text }], findings }),
    ).Humanas;
  }

  it("rejects a count the page writes as a longer number", () => {
    const text = ["Paper 2", "| Humanas | 1.000 questões |"].join("\n");

    expect(read(text, [finding(2, { questions: stated("Humanas | 1", 1) })])).toBeNull();
  });

  it("keeps points the page writes with cents", () => {
    const text = ["Paper 2", "| Humanas | 28,00 |"].join("\n");

    expect(read(text, [finding(2, { maxPoints: stated("Humanas | 28", 28) })])).toStrictEqual([
      {
        citation: { passage: "Humanas | 28", sourceId: "guide" },
        maxPoints: 28,
        part: "Paper 2",
        questions: null,
      },
    ]);
  });
});

describe("checks beyond the quote", () => {
  it("rejects a count shared with a subject that has its own minimum", () => {
    const passage = "24 questions covering Physics and Chemistry";

    const exam = content({
      parts: [{ ...scoredPart("Chemistry"), minimum: { unit: "points", value: 5 } }],
      subjects: [
        subject({ group: "P1", name: "Physics", otherGroups: ["P2"] }),
        subject({ group: "P2", name: "Chemistry" }),
      ],
    });

    const result = applyPartNumbers({
      content: exam,
      documents: [{ sourceId: "guide", text: `P2\n${passage}` }],
      findings: [finding(2, { questions: stated(passage, 24) })],
    });

    expect(partNumbersOf(result).Physics).toBeNull();
  });

  it("never takes a total row's number for the subject quoted above it", () => {
    const exam = content({
      subjects: [subject({ group: "Paper 1", name: "Physics", otherGroups: ["Paper 2"] })],
    });

    const passage = "Physics: 4 questions\nTotal: 40 questions";

    const result = applyPartNumbers({
      content: exam,
      documents: [{ sourceId: "guide", text: `Paper 2\n${passage}` }],
      findings: [finding(2, { questions: stated(passage, 40, "questions") })],
    });

    expect(partNumbersOf(result).Physics).toBeNull();
  });

  it("never lends the next field's label to the number before it", () => {
    const exam = content({
      subjects: [subject({ group: "Paper 1", name: "Physics", otherGroups: ["Paper 2"] })],
    });

    const passage = "Physics: Questions: 4 Points: 40";

    const read = (value: number) =>
      partNumbersOf(
        applyPartNumbers({
          content: exam,
          documents: [{ sourceId: "guide", text: `Paper 2\n${passage}` }],
          findings: [finding(2, { maxPoints: stated(passage, value, "Points") })],
        }),
      ).Physics;

    expect(read(4)).toBeNull();
    expect(read(40)).toMatchObject([{ maxPoints: 40, part: "Paper 2" }]);
  });

  it("asks a quote that stops before the entry's other number for its label", () => {
    const exam = content({
      subjects: [subject({ group: "Paper 1", name: "Physics", otherGroups: ["Paper 2"] })],
    });

    const result = applyPartNumbers({
      content: exam,
      documents: [{ sourceId: "guide", text: "Paper 2\nPhysics: 4 questions, 40 points" }],
      findings: [finding(2, { maxPoints: stated("Physics: 4 questions", 4, "points") })],
    });

    expect(partNumbersOf(result).Physics).toBeNull();
  });
});
