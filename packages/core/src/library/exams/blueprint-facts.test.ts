import { describe, expect, it } from "vitest";
import { DOCUMENTS, NOTICE, blueprintExtraction } from "./_test-utils/blueprint-extraction";
import { listBlueprintFacts, toCitedFacts } from "./blueprint-facts";
import { findStatedTopics } from "./blueprint-passages";

function countedFormat({
  countPassage,
  kind,
}: {
  countPassage: string;
  kind: "multipleChoice" | "numeric";
}) {
  return {
    count: { per: "section" as const, unit: "questions" as const, value: 4 },
    countPassage,
    description: kind,
    document: 1,
    entry: null,
    kind,
    markingPassage: null,
    options: null,
    partialCredit: null,
    passage: NOTICE.slice(0, 40),
    sections: [],
    select: null,
  };
}

function examDate(date: string, passage: string) {
  return {
    date,
    document: 1,
    kind: "exam" as const,
    label: passage.split(" | ")[0]!,
    passage,
    startTime: null,
  };
}

describe(listBlueprintFacts, () => {
  it("marks facts whose passage isn't in the cited document, or cite a missing one", () => {
    const facts = listBlueprintFacts({ documents: DOCUMENTS, extraction: blueprintExtraction() });
    const found = Object.fromEntries(facts.map((fact) => [fact.id, fact.found]));

    expect(found).toMatchObject({
      "formats.0": true,
      "mock.scoring": true,
      reusePolicy: true,
      "rules.0": false,
      "subjects.0": true,
      "subjects.1": false,
    });

    expect(toCitedFacts(facts).map((fact) => fact.id)).not.toContain("rules.0");
  });

  it("claims a scale's step with its range, since a score is rounded to it", () => {
    const extraction = blueprintExtraction();
    const scale = { fromPercent: null, max: 100, min: 0, name: null, passScore: null, step: 25 };

    const facts = listBlueprintFacts({
      documents: DOCUMENTS,
      extraction: {
        ...extraction,
        mock: { ...extraction.mock!, scoring: { ...extraction.mock!.scoring, scale } },
      },
    });

    expect(facts.find((fact) => fact.id === "mock.scoring.scale")?.statement).toBe(
      "The result is reported on a scale (up to 100, in steps of 25)",
    );
  });

  it("claims a row's points for some questions when another row scores the same part", () => {
    const extraction = blueprintExtraction();
    const passages = [{ document: 1, passage: NOTICE.slice(0, 40) }];

    type Row = NonNullable<typeof extraction.mock>["scoring"]["marking"][number];

    const row: Row = {
      format: null,
      part: null,
      passages,
      points: 1,
      questions: 12,
      select: null,
      wrongPoints: null,
    };

    const statement = (marking: Row[]) =>
      listBlueprintFacts({
        documents: DOCUMENTS,
        extraction: {
          ...extraction,
          mock: { ...extraction.mock!, scoring: { ...extraction.mock!.scoring, marking } },
        },
      }).find((fact) => fact.id === "mock.scoring.marking.0")?.statement;

    expect(statement([row])).toBe("In the whole exam, a right answer earns 1 point");

    expect(statement([row, { ...row, points: 2, questions: 8 }])).toBe(
      "In the whole exam, a right answer to some of its questions earns 1 point",
    );

    expect(statement([row, { ...row, format: "trueFalse", points: 2 }])).toBe(
      "In the whole exam, a right answer to some of its questions earns 1 point",
    );
  });

  it("keeps the total confirmable when a section quotes a line the documents don't have", () => {
    const extraction = blueprintExtraction();
    const [section] = extraction.mock!.sections;
    const misquoted = { document: 1, passage: "A line the notice never states." };

    const total = listBlueprintFacts({
      documents: DOCUMENTS,
      extraction: {
        ...extraction,
        mock: {
          ...extraction.mock!,
          passages: [{ document: 1, passage: NOTICE.slice(0, 40) }],
          sections: [{ ...section!, passages: [...section!.passages, misquoted] }],
          totalQuestions: 45,
        },
      },
    }).find((fact) => fact.id === "mock.totalQuestions");

    expect(total?.found).toBe(true);
  });

  it("counts an objective part's questions apart from the written tasks timed with it", () => {
    const extraction = blueprintExtraction();
    type Section = NonNullable<typeof extraction.mock>["sections"][number];
    const objective: Section = { ...extraction.mock!.sections[0]!, name: "Paper", questions: 20 };
    const written: Section = { ...objective, kind: "written", questions: null };

    const questions = (sections: Section[]) =>
      listBlueprintFacts({
        documents: DOCUMENTS,
        extraction: { ...extraction, mock: { ...extraction.mock!, sections } },
      }).find((fact) => fact.id === "mock.sections.0.questions")?.statement;

    expect(questions([objective])).toBe('Timed part of the exam "Paper" has 20 questions');

    expect(questions([objective, written])).toBe(
      'Timed part of the exam "Paper" has 20 questions, not counting its written tasks (essays, worked solutions and other long answers)',
    );
  });

  it("names a sitting's day only when the exam has several", () => {
    const extraction = blueprintExtraction();
    const first = extraction.mock!.sections[0]!;

    const minutes = (sections: (typeof first)[]) =>
      listBlueprintFacts({
        documents: DOCUMENTS,
        extraction: { ...extraction, mock: { ...extraction.mock!, sections } },
      }).find((fact) => fact.id === "mock.sections.0.minutes")?.statement;

    expect(minutes([{ ...first, day: 1 }])).toBe(
      `Timed part of the exam "${first.name}" lasts ${first.minutes} minutes`,
    );

    expect(
      minutes([
        { ...first, day: 1 },
        { ...first, day: 2, name: "Dia 2" },
      ]),
    ).toBe(`Timed part of the exam "${first.name}" on exam day 1 lasts ${first.minutes} minutes`);
  });

  it("gives every detail its own claim, so a subject's claim names only the subject", () => {
    const facts = listBlueprintFacts({ documents: DOCUMENTS, extraction: blueprintExtraction() });
    const statements = Object.fromEntries(facts.map((fact) => [fact.id, fact.statement]));

    expect(statements).toMatchObject({
      "formats.0":
        "Question format: multiple-choice questions, answered by picking among given options or by picking words or items in a text",
      "formats.0.description": "Question format: Múltipla escolha com cinco alternativas",
      "mock.scoring": "Scoring: scored with item response theory",
      "mock.scoring.description": "Scoring: Proficiência pela TRI",
      "mock.sections.0": 'Timed part of the exam "Linguagens"',
      "mock.sections.0.day": 'Timed part of the exam "Linguagens" is on exam day 1',
      "mock.sections.0.minutes":
        'Timed part of the exam "Linguagens" on exam day 1 lasts 330 minutes',
      "mock.sections.0.questions": 'Timed part of the exam "Linguagens" has 45 questions',
      "subjects.0": 'Subject "Linguagens"',
      "subjects.0.questions": 'Subject "Linguagens" has 45 questions',
      "subjects.0.weight": 'Subject "Linguagens" is worth 25% of the final score',
    });

    expect(statements).not.toHaveProperty(["mock.sections.1.minutes"]);
    expect(statements).not.toHaveProperty(["subjects.1.weight"]);
    expect(statements).toHaveProperty(["subjects.1.questions"]);
  });

  it("claims how many options candidates take once for the choice, never on an option", () => {
    const base = blueprintExtraction();
    const [languages] = base.subjects;
    const moduleOption = (name: string) => ({ ...languages!, choiceGroup: "Módulos", name });

    const extraction = blueprintExtraction({
      choiceGroups: [{ name: "Módulos", passages: languages!.passages, take: 2 }],
      subjects: [moduleOption("Biología"), moduleOption("Premedicina")],
    });

    const statements = Object.fromEntries(
      listBlueprintFacts({ documents: DOCUMENTS, extraction }).map((fact) => [
        fact.id,
        fact.statement,
      ]),
    );

    expect(statements).toMatchObject({
      "choiceGroups.0": 'Each candidate takes 2 of the options of "Módulos"',
      "subjects.1.choiceGroup": 'Option "Premedicina" is one of the options of "Módulos"',
    });
  });

  it("reads every passage a claim cites, so a count stated elsewhere can support it", () => {
    const facts = listBlueprintFacts({ documents: DOCUMENTS, extraction: blueprintExtraction() });
    const questions = toCitedFacts(facts).find((fact) => fact.id === "subjects.0.questions");

    expect(questions?.passage).toBe(
      "LINGUAGENS: 1 Língua Portuguesa. 2 Literatura. … Cada prova objetiva terá 45 (quarenta e cinco) questões de múltipla escolha.",
    );
  });

  it("gives a part's claims the found passages quoted elsewhere that name it", () => {
    const facts = listBlueprintFacts({ documents: DOCUMENTS, extraction: blueprintExtraction() });

    const passages = Object.fromEntries(
      toCitedFacts(facts).map((fact) => [fact.id, fact.passage.split(" … ")]),
    );

    expect(passages["mock.sections.0.minutes"]).toStrictEqual([
      "14.3 O cálculo das proficiências terá como base a Teoria de Resposta ao Item (TRI).",
      "Cada prova objetiva terá 45 (quarenta e cinco) questões de múltipla escolha.",
      "LINGUAGENS: 1 Língua Portuguesa. 2 Literatura.",
      "| Aplicação | 8/11 e 15/11/2026 |",
    ]);

    expect(passages["mock.sections.1"]).toHaveLength(2);
    expect(passages["mock.scoring"]).toHaveLength(2);
  });

  it("finds a part's name in any word order, as a notice labels it its own way", () => {
    const discursive = "10.1 A prova discursiva (P4) valerá 50,00 pontos.";
    const extraction = blueprintExtraction();

    const facts = listBlueprintFacts({
      documents: [{ sourceId: "notice", text: `${NOTICE}\n${discursive}` }],
      extraction: {
        ...extraction,
        formats: [
          {
            count: null,
            countPassage: null,
            description: "Discursiva",
            document: 1,
            entry: null,
            kind: "essay",
            markingPassage: null,
            options: null,
            partialCredit: null,
            passage: discursive,
            sections: [],
            select: null,
          },
        ],
        mock: {
          ...extraction.mock!,
          sections: [
            {
              breakAfterMinutes: null,
              day: null,
              kind: "written",
              minutes: 240,
              name: "(P4) Discursiva",
              navigation: null,
              passages: [],
              questions: null,
              tasks: [],
              tools: null,
            },
          ],
        },
      },
    });

    const minutes = facts.find((fact) => fact.id === "mock.sections.0.minutes");

    expect(minutes?.found).toBe(true);
    expect(minutes?.citations.map((citation) => citation.passage)).toContain(discursive);
  });

  it("checks a listening part against the lines that state it, apart from the section's summary", () => {
    const summary = "What's in the Listening test? … Number of questions: 40";
    const part = "What's in the Listening test? … Part 1: a conversation in an everyday context";
    const count = "The Listening test has four parts, with 10 questions in each part.";
    const once = "Test takers hear the recordings once only.";
    const extraction = blueprintExtraction();

    const facts = listBlueprintFacts({
      documents: [
        {
          sourceId: "format",
          text: [
            "What's in the Listening test?",
            "Number of questions: 40",
            "Part 1: a conversation in an everyday context",
            count,
            once,
          ].join("\n"),
        },
      ],
      extraction: {
        ...extraction,
        mock: {
          ...extraction.mock!,
          passages: [
            { document: 1, passage: summary },
            { document: 1, passage: once },
          ],
          sections: [
            {
              breakAfterMinutes: null,
              day: null,
              kind: "listening",
              minutes: null,
              name: "Listening",
              navigation: null,
              passages: [],
              questions: 40,
              tasks: [
                {
                  count: 10,
                  description: "Part 1: a conversation between two speakers in an everyday context",
                  passages: [
                    { document: 1, passage: part },
                    { document: 1, passage: count },
                    { document: 1, passage: once },
                  ],
                  plays: 1,
                },
              ],
              tools: null,
            },
          ],
        },
      },
    });

    const cited = (id: string) =>
      facts.find((fact) => fact.id === id)?.citations.map((citation) => citation.passage);

    expect(cited("mock.sections.0.tasks.0")).toStrictEqual([part, count, once, summary]);
    expect(cited("mock.sections.0.tasks.0.plays")).toStrictEqual([part, count, once, summary]);
    expect(facts.find((fact) => fact.id === "mock.sections.0.tasks.0")?.found).toBe(true);

    expect(
      facts
        .filter((fact) => fact.id.startsWith("mock.sections.0.tasks.0"))
        .map((fact) => fact.statement),
    ).toStrictEqual([
      `Timed part of the exam "Listening": the recording part quoted as "${part}" has 10 questions`,
      'Timed part of the exam "Listening" has a recording part: Part 1: a conversation between two speakers in an everyday context',
      `Timed part of the exam "Listening": the recording part quoted as "${part}" is played 1 time`,
    ]);
  });

  it("checks a section's time and count against its own lines, though they don't name it", () => {
    const overview = "In IELTS, there are four sections: Listening, Reading, Writing and Speaking.";
    const time = "Summary … Time allowed: 60 minutes";
    const count = "Summary … Number of questions: 40";
    const extraction = blueprintExtraction();

    const facts = listBlueprintFacts({
      documents: [
        {
          sourceId: "format",
          text: [
            overview,
            "What's in the Reading test?",
            "Summary",
            "Time allowed: 60 minutes",
            "Number of questions: 40",
          ].join("\n"),
        },
      ],
      extraction: {
        ...extraction,
        mock: {
          ...extraction.mock!,
          passages: [{ document: 1, passage: overview }],
          sections: [
            {
              breakAfterMinutes: null,
              day: null,
              kind: "objective",
              minutes: 60,
              name: "Reading",
              navigation: null,
              passages: [
                { document: 1, passage: time },
                { document: 1, passage: count },
                { document: 1, passage: overview },
              ],
              questions: 40,
              tasks: [],
              tools: null,
            },
          ],
        },
      },
    });

    const cited = (id: string) =>
      facts.find((fact) => fact.id === id)?.citations.map((citation) => citation.passage);

    expect(cited("mock.sections.0.minutes")).toStrictEqual([time, count, overview]);
    expect(cited("mock.sections.0.questions")).toStrictEqual([time, count, overview]);
    expect(facts.find((fact) => fact.id === "mock.sections.0.minutes")?.found).toBe(true);
  });

  it("checks a section's exam day against every exam date, and a total apart from written tasks", () => {
    const objective = "Aplicação da prova objetiva da Primeira Fase | 29/3/2026";
    const portuguese = "Aplicação da prova escrita de Língua Portuguesa (manhã) | 25/4/2026";
    const law = "Aplicação da prova escrita de Direito (manhã) | 3/5/2026";
    const lasts = "Direito | 5 horas | Duas questões discursivas de até 60 linhas";
    const extraction = blueprintExtraction();

    const facts = listBlueprintFacts({
      documents: [{ sourceId: "notice", text: [objective, portuguese, law, lasts].join("\n") }],
      extraction: {
        ...extraction,
        dates: [
          examDate("2026-03-29", objective),
          examDate("2026-04-25", portuguese),
          examDate("2026-05-03", law),
        ],
        mock: {
          ...extraction.mock!,
          passages: [],
          sections: [
            {
              breakAfterMinutes: null,
              day: 3,
              kind: "written",
              minutes: 300,
              name: "Direito",
              navigation: null,
              passages: [
                { document: 1, passage: lasts },
                { document: 1, passage: law },
              ],
              questions: null,
              tasks: [],
              tools: null,
            },
          ],
          totalQuestions: 240,
        },
      },
    });

    const cited = (id: string) =>
      facts.find((fact) => fact.id === id)?.citations.map((citation) => citation.passage);

    expect(facts.find((fact) => fact.id === "mock.totalQuestions")?.statement).toBe(
      "The exam has 240 questions or items in total, not counting its written tasks (essays, worked solutions and other long answers)",
    );

    expect(cited("mock.sections.0.day")).toStrictEqual([lasts, law, objective, portuguese]);
    expect(cited("mock.sections.0.minutes")).toStrictEqual([lasts, law, objective, portuguese]);
    expect(cited("mock.sections.0")).toStrictEqual([lasts, law]);
  });

  it("checks a format's partial credit against the marking it quotes apart from the format", () => {
    const format = "ONE OR MORE THAN ONE of these four option(s) is(are) correct answer(s).";

    const marking =
      "Partial Marks : +1 If two or more options are correct but ONLY one option is chosen";

    const extraction = blueprintExtraction();

    const facts = listBlueprintFacts({
      documents: [{ sourceId: "notice", text: `${NOTICE}\n${format}\n${marking}` }],
      extraction: {
        ...extraction,
        formats: [
          {
            count: null,
            countPassage: null,
            description: "One or more options correct",
            document: 1,
            entry: null,
            kind: "multipleChoice",
            markingPassage: marking,
            options: 4,
            partialCredit: "perOption",
            passage: format,
            sections: [],
            select: "all",
          },
        ],
      },
    });

    const credit = facts.find((fact) => fact.id === "formats.0.partialCredit");

    expect(credit?.found).toBe(true);

    expect(credit?.citations.map((citation) => citation.passage)).toStrictEqual(
      expect.arrayContaining([format, marking]),
    );
  });

  it("names the question type a partial-credit rule or a count is for by its own line, never the model's description", () => {
    const format = "Identify the words in the transcript that differ from what is said.";
    const marking = "For any wrong options chosen, one point is deducted.";

    const facts = listBlueprintFacts({
      documents: [{ sourceId: "notice", text: `${NOTICE}\n${format}\n${marking}` }],
      extraction: {
        ...blueprintExtraction(),
        formats: [
          {
            count: { per: "section", unit: "questions", value: 3 },
            countPassage: null,
            description: "Select the words that differ from the recording, three tasks a test",
            document: 1,
            entry: null,
            kind: "multipleChoice",
            markingPassage: marking,
            options: null,
            partialCredit: "plusMinus",
            passage: format,
            sections: [],
            select: "all",
          },
        ],
      },
    });

    const statements = ["formats.0.partialCredit", "formats.0.count"].map(
      (id) => facts.find((fact) => fact.id === id)?.statement,
    );

    for (const statement of statements) {
      expect(statement).toContain(format);
      expect(statement).not.toContain("three tasks a test");
    }
  });

  it("checks a format's count against the line that counts it, never another format's", () => {
    const single =
      "SECTION 1 This section contains FOUR (04) questions with ONLY ONE correct option.";

    const numeric =
      "SECTION 3 This section contains FOUR (04) questions. The answer is a NUMERICAL VALUE.";

    const facts = listBlueprintFacts({
      documents: [{ sourceId: "notice", text: `${NOTICE}\n${single}\n${numeric}` }],
      extraction: {
        ...blueprintExtraction(),
        formats: [
          countedFormat({ countPassage: single, kind: "multipleChoice" }),
          countedFormat({ countPassage: numeric, kind: "numeric" }),
        ],
        mock: null,
      },
    });

    const count = facts.find((fact) => fact.id === "formats.1.count");

    expect(count?.found).toBe(true);
    expect(count?.statement).toContain(": 4");
    expect(count?.citations.map((citation) => citation.passage)).toContain(numeric);
    expect(count?.citations.map((citation) => citation.passage)).not.toContain(single);
  });
});

describe(findStatedTopics, () => {
  it("keeps the topics the cited document states word for word, across PDF line breaks", () => {
    const [subject] = blueprintExtraction().subjects;

    expect(findStatedTopics({ documents: DOCUMENTS, subject: subject! })).toStrictEqual([
      "Língua Portuguesa",
      "Língua Estrangeira (Inglês ou Espanhol)",
    ]);
  });

  it("keeps a document's topics when it has no text to search, like its passages", () => {
    const [subject] = blueprintExtraction().subjects;

    expect(
      findStatedTopics({ documents: [{ sourceId: "photo", text: null }], subject: subject! }),
    ).toStrictEqual(subject!.topics);
  });
});
