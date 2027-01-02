import { describe, expect, it } from "vitest";
import { DOCUMENTS, NOTICE, blueprintExtraction } from "./_test-utils/blueprint-extraction";
import { listBlueprintFacts, toCitedFacts } from "./blueprint-facts";
import { findStatedTopics } from "./blueprint-passages";
import { keepStatedSentences } from "./stated-sentences";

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
            fewest: null,
            fixedPicks: [],
            name: "Optional papers",
            passages: [{ document: 1, passage: "set by the course each candidate applies to" }],
            take: 2,
          },
        ],
      }),
    });

    expect(toCitedFacts(facts).find((fact) => fact.id === "choiceGroups.0")?.passage).toBe(line);
  });

  it("checks an option in the whole line that lists it, when its quote elides its name", () => {
    const line =
      "Candidates may also sit any of these subjects: Biology, Geography, Physics, Chemistry (together, the elective subjects).";

    const base = blueprintExtraction();
    const [, math] = base.subjects;
    const passages = [{ document: 1, passage: "any of these subjects: Biology, … Chemistry" }];

    const facts = listBlueprintFacts({
      documents: [{ sourceId: "notice", text: `Subjects\n${line}\nRules` }],
      extraction: blueprintExtraction({
        choiceGroups: [{ fewest: 0, fixedPicks: [], name: "Electives", passages, take: 4 }],
        subjects: ["Biology", "Geography", "Physics", "Chemistry"].map((name) => ({
          ...math!,
          choiceGroup: "Electives",
          name,
          passages,
        })),
      }),
    });

    expect(toCitedFacts(facts).find((fact) => fact.id === "subjects.2")?.passage).toBe(line);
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

  it("counts an objective part's questions apart from the written tasks timed with it, naming each part by its place in the paper", () => {
    const extraction = blueprintExtraction();
    type Section = NonNullable<typeof extraction.mock>["sections"][number];
    const objective: Section = { ...extraction.mock!.sections[0]!, name: "Paper", questions: 20 };
    const written: Section = { ...objective, kind: "written", questions: null };

    const statement = (sections: Section[], id: string) =>
      listBlueprintFacts({
        documents: DOCUMENTS,
        extraction: { ...extraction, mock: { ...extraction.mock!, sections } },
      }).find((fact) => fact.id === id)?.statement;

    expect(statement([objective], "mock.sections.0.questions")).toBe(
      'Timed part of the exam "Paper" has 20 questions',
    );

    expect(statement([objective, written], "mock.sections.0.questions")).toBe(
      'Timed part 1 of 2 of the exam "Paper" has 20 questions, not counting its written tasks (essays, worked solutions and other long answers)',
    );

    expect(statement([objective, written], "mock.sections.1")).toBe(
      'Timed part 2 of 2 of the exam "Paper"',
    );

    expect(statement([objective, written], "mock.sections.0.minutes")).toBe(
      `Timed part of the exam "Paper" lasts ${objective.minutes} minutes`,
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

  it("claims a day as its date, since no passage says which day it is", () => {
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
      'Timed part of the exam "Matemática" takes place on 2026-11-15',
    );

    expect(statements["mock.sections.1.minutes"]).toBe(
      'Timed part of the exam "Matemática" on 2026-11-15 lasts 300 minutes',
    );
  });

  it("checks an exam day and its start time in the lines of the parts sat that day", () => {
    const firstDay = "No primeiro dia, as provas terão início às 13h30.";
    const secondDay = "No segundo dia, as provas terão início às 9h.";
    const extraction = blueprintExtraction();
    const [day1] = extraction.dates;
    const day2 = { ...day1!, date: "2026-11-15", label: "2º dia", startTime: "09:00" };
    const [first, second] = extraction.mock!.sections;

    const facts = listBlueprintFacts({
      documents: [{ sourceId: "notice", text: [NOTICE, firstDay, secondDay].join("\n") }],
      extraction: {
        ...extraction,
        dates: [day1!, day2],
        mock: {
          ...extraction.mock!,
          sections: [
            { ...first!, passages: [{ document: 1, passage: firstDay }] },
            { ...second!, passages: [{ document: 1, passage: secondDay }] },
          ],
        },
      },
    });

    const cited = toCitedFacts(facts).filter((fact) => fact.id.startsWith("dates.1"));

    expect(cited.map((fact) => fact.id)).toStrictEqual(["dates.1", "dates.1.startTime"]);

    for (const fact of cited) {
      expect(fact.passage).toContain(secondDay);
      expect(fact.passage).not.toContain(firstDay);
    }
  });

  it("never claims a date for a day when the dates are alternatives or a part has no day", () => {
    const extraction = blueprintExtraction();
    const [day1] = extraction.dates;
    const day2 = { ...day1!, date: "2026-11-15", label: "2º dia" };
    const [first, second] = extraction.mock!.sections;

    const dayClaim = (overrides: Partial<typeof extraction>) =>
      listBlueprintFacts({
        documents: DOCUMENTS,
        extraction: { ...extraction, dates: [day1!, day2], ...overrides },
      }).find((fact) => fact.id === "mock.sections.1.day")?.statement;

    expect(dayClaim({ edition: { ...extraction.edition, oneDatePerCandidate: true } })).toBe(
      'Part of the exam "Matemática" takes place on exam day 2',
    );

    expect(
      dayClaim({
        mock: {
          ...extraction.mock!,
          sections: [
            { ...first!, day: null },
            { ...second!, day: 1 },
            { ...second!, day: 2 },
          ],
        },
      }),
    ).toBe('Part of the exam "Matemática" takes place on exam day 1');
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
      'Timed part of the exam "Matemática" takes place on exam day 3',
    );

    expect(statements["mock.sections.1.minutes"]).toBe(
      'Timed part of the exam "Matemática" on exam day 3 lasts 300 minutes',
    );
  });

  it("checks a subject's count with the line of the whole test's total, which says what a point is", () => {
    const row = "| DISCIPLINA | PONTOS | … | 1. Língua Portuguesa | 10 |";
    const total = "10.1 A Prova Objetiva terá 90 questões. A Prova Objetiva valerá 90 pontos.";
    const base = blueprintExtraction();

    const facts = listBlueprintFacts({
      documents: [
        {
          sourceId: "notice",
          text: `${total}\n| DISCIPLINA | PONTOS |\n| 1. Língua Portuguesa | 10 |`,
        },
      ],
      extraction: blueprintExtraction({
        mock: { ...base.mock!, passages: [{ document: 1, passage: total }] },
        subjects: [
          {
            ...base.subjects[0]!,
            name: "Língua Portuguesa",
            passages: [{ document: 1, passage: row }],
            questions: 10,
          },
        ],
      }),
    });

    const cited = toCitedFacts(facts);

    expect(cited.find((fact) => fact.id === "subjects.0")?.passage).toBe(row);
    expect(cited.find((fact) => fact.id === "subjects.0.questions")?.passage).toContain(total);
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

  function writtenFacts(task: {
    description: string;
    officialIdentifier?: string;
    subjects?: string[];
  }) {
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
                  officialIdentifier: task.officialIdentifier ?? null,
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
          {
            ...extraction.subjects[1]!,
            group: "Conhecimentos específicos (P2)",
            name: "Linguística",
          },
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

  it("names a task by the label its own line starts with, never by an invented one or another cell", () => {
    const quoted = findTaskFact(
      writtenFacts({ description: "questões discursivas", officialIdentifier: "b" }),
      "",
    );

    const invented = findTaskFact(
      writtenFacts({ description: "questões discursivas", officialIdentifier: "Questão 1" }),
      "",
    );

    const cell = findTaskFact(
      writtenFacts({ description: "questões discursivas", officialIdentifier: "20" }),
      "",
    );

    expect(quoted?.statement).toContain('like this (task "b"): questões discursivas');
    expect(invented?.statement).toContain("like this: questões discursivas");
    expect(cell?.statement).toContain("like this: questões discursivas");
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
      'Subject "Linguagens"; Subject group "Conhecimentos específicos"; Choice "Especialidade" (each candidate\'s own option): the written task "questões discursivas" asks about them',
    );
  });

  it("claims subjects named one by one that make up a whole group as that group", () => {
    const whole = writtenFacts({ description: "questões", subjects: ["Ética", "Linguística"] });
    const part = writtenFacts({ description: "questões", subjects: ["Ética", "Linguagens"] });

    expect(findTaskFact(whole, ".subjects")?.statement).toBe(
      'Subject group "Conhecimentos específicos": the written task "questões" asks about it',
    );

    expect(findTaskFact(part, ".subjects")?.statement).toBe(
      'Subject "Ética"; Subject "Linguagens": the written task "questões" asks about them',
    );
  });

  it("cites a task's table row from the row whose merged cell names its test", () => {
    const essayRow = "| Língua Portuguesa | 4 horas | Redação sobre tema geral | 70,00 |";
    const summaryRow = "|  |  | Elaboração de um resumo | 30,00 |";
    const extraction = blueprintExtraction();
    const section = extraction.mock!.sections[0]!;

    const task = listBlueprintFacts({
      documents: [{ sourceId: "notice", text: `${NOTICE}\n${essayRow}\n${summaryRow}` }],
      extraction: {
        ...extraction,
        mock: {
          ...extraction.mock!,
          sections: [
            {
              ...section,
              kind: "written",
              name: "Prova escrita de Língua Portuguesa",
              tasks: [
                {
                  count: 1,
                  description: "Elaboração de um resumo",
                  handwritten: null,
                  lines: null,
                  officialIdentifier: null,
                  passages: [{ document: 1, passage: "Elaboração de um resumo | 30,00" }],
                  plays: null,
                  points: 30,
                },
              ],
            },
          ],
        },
      },
    }).find((fact) => fact.id === "mock.sections.0.tasks.0");

    expect(task?.found).toBe(true);
    expect(task?.citations[0]?.passage).toBe(`${essayRow}\n${summaryRow}`);
  });
});

describe("subject group facts", () => {
  const SYLLABUS = [
    "15.2.3 CONHECIMENTOS COMPLEMENTARES",
    "AUDITORIA: 1 Normas de auditoria.",
    "15.2.4 CONHECIMENTOS ESPECÍFICOS",
    "CARGO 4: AUDITOR – ESPECIALIDADE: DESENVOLVIMENTO DE SISTEMAS",
    "ENGENHARIA DE SOFTWARE: 1 Problemas e requisitos.",
  ].join("\n");

  function groupCitations(subjects: { group: string; line: string; name: string }[]) {
    const extraction = blueprintExtraction();
    const [template] = extraction.subjects;

    const facts = listBlueprintFacts({
      documents: [{ sourceId: "notice", text: `${NOTICE}\n${SYLLABUS}` }],
      extraction: {
        ...extraction,
        subjects: subjects.map(({ group, line, name }) => ({
          ...template!,
          group,
          name,
          passages: [{ document: 1, passage: line }],
        })),
      },
    });

    return subjects.map(
      (_, index) =>
        facts
          .find((fact) => fact.id === `subjects.${index}.group`)
          ?.citations.map((citation) => citation.passage) ?? [],
    );
  }

  it("cites the syllabus heading a subject's lines sit under, and no other group's", () => {
    const [specific, wrong] = groupCitations([
      {
        group: "Conhecimentos específicos (P3)",
        line: "ENGENHARIA DE SOFTWARE: 1 Problemas e requisitos.",
        name: "Engenharia de Software",
      },
      {
        group: "Conhecimentos específicos (P3)",
        line: "AUDITORIA: 1 Normas de auditoria.",
        name: "Auditoria",
      },
      {
        group: "Conhecimentos complementares (P2)",
        line: "15.2.3 CONHECIMENTOS COMPLEMENTARES",
        name: "Complementares",
      },
    ]);

    expect(specific).toContain("15.2.4 CONHECIMENTOS ESPECÍFICOS");
    expect(wrong).not.toContain("15.2.4 CONHECIMENTOS ESPECÍFICOS");
    expect(wrong).not.toContain("15.2.3 CONHECIMENTOS COMPLEMENTARES");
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

  it("keeps a topic another document writes whole when the cited one draws its formula", () => {
    const pdf =
      "Matematica di base\nEsistenza delle soluzioni di equazioni del tipo , funzioni inverse";

    const page = "Esistenza delle soluzioni di equazioni del tipo f(x) = a, funzioni inverse";
    const topic = "Esistenza delle soluzioni di equazioni del tipo f(x) = a, funzioni inverse";

    const subject = {
      ...blueprintExtraction().subjects[0]!,
      name: "Matematica di base",
      passages: [{ document: 1, passage: "Matematica di base" }],
      topics: [topic, "Teorema inventato"],
    };

    expect(
      findStatedTopics({
        documents: [
          { sourceId: "pdf", text: pdf },
          { sourceId: "page", text: page },
        ],
        subject,
      }),
    ).toStrictEqual([topic]);
  });

  it("keeps a document's topics when it has no text to search, like its passages", () => {
    const [subject] = blueprintExtraction().subjects;

    expect(
      findStatedTopics({ documents: [{ sourceId: "photo", text: null }], subject: subject! }),
    ).toStrictEqual(subject!.topics);
  });
});

describe(keepStatedSentences, () => {
  it("keeps the leading sentences a document states of an item a page footer breaks", () => {
    const item =
      "3.6.10 Интерференция света. Когерентные источники. Условия наблюдения максимумов и минимумов";

    const text =
      "3.6.10 Интерференция света. Когерентные источники. Условия наблюдения максимумов и БУ Кодификатор ЕГЭ 18 / 21 минимумов";

    const subject = {
      ...blueprintExtraction().subjects[0]!,
      passages: [],
      topicHeadings: [{ firstTopic: item, name: "Оптика" }],
      topics: [item, "Придуманная тема. Совсем"],
    };

    const kept = keepStatedSentences({ documents: [{ sourceId: "codifier", text }], subject });
    const sentences = "3.6.10 Интерференция света. Когерентные источники";

    expect(kept.topics).toStrictEqual([sentences, "Придуманная тема. Совсем"]);
    expect(kept.topicHeadings).toStrictEqual([{ firstTopic: sentences, name: "Оптика" }]);
  });

  it("never cuts an item at its number's own period", () => {
    const subject = {
      ...blueprintExtraction().subjects[0]!,
      passages: [],
      topicHeadings: [],
      topics: ["1. Photosynthesis"],
    };

    const text = "page 1\nBiology syllabus\nPhotosynthesis";

    expect(
      keepStatedSentences({ documents: [{ sourceId: "syllabus", text }], subject }).topics,
    ).toStrictEqual(["1. Photosynthesis"]);
  });
});
