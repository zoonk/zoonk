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

describe(listBlueprintFacts, () => {
  it("checks a choice's count in the whole line it was quoted from, which says what it counts", () => {
    const line =
      "Candidates sit two of the optional papers. They are set by the course each candidate applies to.";

    const facts = listBlueprintFacts({
      documents: [{ sourceId: "notice", text: `Optional papers\n${line}\n• Geography` }],
      extraction: blueprintExtraction({
        choiceGroups: [
          {
            name: "Optional papers",
            passages: [{ document: 1, passage: "set by the course each candidate applies to" }],
            take: 2,
          },
        ],
      }),
    });

    expect(toCitedFacts(facts).find((fact) => fact.id === "choiceGroups.0")?.passage).toBe(line);
  });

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

  it("names a day's date and the dates it counts, since no passage says which day it is", () => {
    const extraction = blueprintExtraction();
    const [day1, , ...rest] = extraction.dates;
    const day2 = { ...day1!, date: "2026-11-15", label: "2º dia" };
    const [first, second] = extraction.mock!.sections;

    const statements = Object.fromEntries(
      listBlueprintFacts({
        documents: DOCUMENTS,
        extraction: {
          ...extraction,
          dates: [day2, day1!, ...rest],
          mock: { ...extraction.mock!, sections: [first!, { ...second!, minutes: 300 }] },
        },
      }).map((fact) => [fact.id, fact.statement]),
    );

    expect(statements["mock.sections.1.day"]).toBe(
      'Timed part of the exam "Matemática" is on exam day 2: it takes place on 2026-11-15, and the exam takes place on these dates, in order: 2026-11-08, 2026-11-15',
    );

    expect(statements["mock.sections.1.minutes"]).toBe(
      'Timed part of the exam "Matemática" on 2026-11-15 lasts 300 minutes',
    );
  });

  it("keeps a day's number alone when the days don't count the dates from 1", () => {
    const extraction = blueprintExtraction();
    const [day1, , ...rest] = extraction.dates;
    const day2 = { ...day1!, date: "2026-11-15", label: "2º dia" };
    const [first, second] = extraction.mock!.sections;

    const statements = Object.fromEntries(
      listBlueprintFacts({
        documents: DOCUMENTS,
        extraction: {
          ...extraction,
          dates: [day1!, day2, ...rest],
          mock: {
            ...extraction.mock!,
            sections: [
              { ...first!, day: 2 },
              { ...second!, day: 3, minutes: 300 },
            ],
          },
        },
      }).map((fact) => [fact.id, fact.statement]),
    );

    expect(statements["mock.sections.1.day"]).toBe(
      'Timed part of the exam "Matemática" is on exam day 3',
    );

    expect(statements["mock.sections.1.minutes"]).toBe(
      'Timed part of the exam "Matemática" on exam day 3 lasts 300 minutes',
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
