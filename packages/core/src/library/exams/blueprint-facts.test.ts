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

function findTaskFact(facts: ReturnType<typeof listBlueprintFacts>, id: string) {
  return facts.find((fact) => fact.id === `mock.sections.0.tasks.0${id}`);
}

describe("written task facts", () => {
  const TASK_LINE = "b) duas questões discursivas, de até 20 linhas";

  const FORMAT_LINE =
    "duas questões discursivas, de até 20 linhas cada, no valor de 15,00 pontos cada";

  const documents = [{ sourceId: "notice", text: `${NOTICE}\n${TASK_LINE}\n${FORMAT_LINE}` }];

  function writtenFacts(task: { description: string; subjects?: string[] }) {
    const extraction = blueprintExtraction();
    const objective = extraction.mock!.sections[0]!;

    return listBlueprintFacts({
      documents,
      extraction: {
        ...extraction,
        formats: [
          {
            ...extraction.formats[0]!,
            kind: "essay",
            passage: FORMAT_LINE,
            sections: ["Prova discursiva"],
          },
        ],
        mock: {
          ...extraction.mock!,
          sections: [
            {
              ...objective,
              kind: "written",
              name: "Prova discursiva",
              questions: null,
              tasks: [
                {
                  count: 2,
                  description: task.description,
                  handwritten: null,
                  lines: 20,
                  officialIdentifier: null,
                  passages: [{ document: 1, passage: TASK_LINE }],
                  plays: null,
                  points: 15,
                  subjects: task.subjects,
                },
              ],
            },
          ],
        },
        subjects: [
          ...extraction.subjects,
          { ...extraction.subjects[1]!, choiceGroup: "Especialidade", name: "Registro e Redação" },
          { ...extraction.subjects[1]!, group: "Conhecimentos específicos (P2)", name: "Ética" },
        ],
      },
    });
  }

  it("claims a task's count without doubling one its description repeats", () => {
    const task = findTaskFact(writtenFacts({ description: "Duas questões discursivas" }), "");

    expect(task?.statement).toBe(
      'Timed part of the exam "Prova discursiva" asks for 2 answers like this: Duas questões discursivas',
    );
  });

  it("cites the format's whole line when the task's own line stops before its points", () => {
    const points = findTaskFact(writtenFacts({ description: "questões discursivas" }), ".points");

    expect(points?.found).toBe(true);
    expect(points?.citations.map((citation) => citation.passage)).toContain(FORMAT_LINE);
  });

  it("names a task's subjects as the parts it asks about, each as a discipline, a group or a choice", () => {
    const subjects = findTaskFact(
      writtenFacts({
        description: "questões discursivas",
        subjects: ["Linguagens", "Conhecimentos específicos (P2)", "Especialidade"],
      }),
      ".subjects",
    );

    expect(subjects?.statement).toBe(
      'Subject "Linguagens"; Subject group "Conhecimentos específicos (P2)"; Choice "Especialidade" (each candidate\'s own option): the written task "questões discursivas" asks about them',
    );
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
