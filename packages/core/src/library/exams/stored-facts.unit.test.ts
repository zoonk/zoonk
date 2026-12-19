import { describe, expect, it } from "vitest";
import { type BlueprintContent, type ExamStructure } from "./blueprint-contract";
import { mergeBlueprintContent } from "./blueprint-diff";
import { keepStoredFacts } from "./stored-facts";

type Mock = NonNullable<ExamStructure["mock"]>;
type Format = ExamStructure["formats"][number];
type Subject = ExamStructure["subjects"][number];

const CITATION = { passage: "Część pisemna trwa 60 minut.", sourceId: "source-1" };

function format(kind: Format["kind"], description: string): Format {
  return { citation: CITATION, description, kind, options: null };
}

function content({
  annexHashes = { "annex-1": "annex-hash-1" },
  conditions = null,
  dates = [],
  formats = [],
  oneDatePerCandidate,
  sourceHash = "hash-1",
  subjects = [],
}: {
  annexHashes?: Record<string, string>;
  conditions?: Mock | null;
  dates?: string[];
  formats?: Format[];
  oneDatePerCandidate?: boolean;
  sourceHash?: string;
  subjects?: Subject[];
}) {
  return {
    edition: {
      annexHashes,
      check: null,
      citations: [],
      dates: dates.map((date) => ({
        citation: CITATION,
        date,
        kind: "exam" as const,
        label: "MCAT",
        startTime: null,
      })),
      noticeUrl: null,
      oneDatePerCandidate,
      questionCount: null,
      sourceHash,
      timeZone: null,
      year: 2027,
    },
    structure: { formats, mock: conditions, rules: [], subjects },
    topicFrequency: [],
  } satisfies BlueprintContent;
}

function mock(sections: Mock["sections"]): Mock {
  return {
    adaptive: false,
    citations: [CITATION],
    order: null,
    scoring: { description: "Punkty", method: "raw" },
    sections,
    timeLimitMinutes: 180,
    totalQuestions: 38,
  };
}

const LISTENING: Mock["sections"][number] = {
  day: 1,
  kind: "listening",
  minutes: 55,
  name: "Comprensión auditiva",
  questions: 38,
  tasks: [
    { count: 5, description: "Conversación", plays: 2 },
    { count: 8, description: "Entrevista", plays: 2 },
  ],
};

const WRITING: Mock["sections"][number] = {
  day: 1,
  kind: "written",
  minutes: 50,
  name: "Expresión escrita",
  questions: null,
  tasks: [
    { count: 1, description: "Essay", key: "written-a", points: 10 },
    { count: 1, description: "Essay", key: "written-b", points: 10 },
  ],
};

type Task = NonNullable<Mock["sections"][number]["tasks"]>[number];
type Sheet = NonNullable<Task["grading"]>;

function sheet(awards?: number[]): Sheet {
  return {
    criteria: [
      {
        citation: CITATION,
        id: "solution",
        points: 3,
        text: "Solution",
        ...(awards && {
          awards: awards.map((points) => ({ citation: CITATION, points, text: `${points} marks` })),
        }),
      },
    ],
    language: null,
    rounding: null,
    zeroing: [],
  };
}

function convention(text: string) {
  return { citation: { ...CITATION, passage: text }, text };
}

function writtenTask(id: string, task: Partial<Task> = {}): Task {
  return { count: 1, description: `Task ${id}`, officialIdentifier: id, ...task };
}

function conventionTask(conventions: Sheet["conventions"], awards?: number[]): Task {
  return writtenTask("21", { grading: { ...sheet(awards), conventions }, points: 3 });
}

const PAPER: Mock["sections"] = [
  { day: 1, kind: "objective", minutes: 235, name: "Paper", questions: 20, tasks: [] },
  {
    day: 1,
    kind: "written",
    minutes: 235,
    name: "Paper",
    questions: null,
    tasks: [
      writtenTask("21", { grading: sheet(), key: "written-21", points: 3 }),
      writtenTask("23", { grading: sheet([0, 1, 2]), key: "written-23", points: 2 }),
      writtenTask("24", { grading: sheet(), key: "written-24", points: 3 }),
    ],
  },
];

function unitsRule(text: string): Sheet["criteria"][number] {
  return { citation: CITATION, id: "units", points: 3, text };
}

function unitsPaper(criteria: Sheet["criteria"]): Mock {
  const grading = { ...sheet(), criteria };
  return mock([PAPER[0]!, { ...PAPER[1]!, tasks: [writtenTask("21", { grading })] }]);
}

function keepConventions({ read, stored }: { read: Task[]; stored: Sheet["conventions"] }) {
  return keepStoredFacts({
    isCited: () => true,
    read: content({ conditions: mock([PAPER[0]!, { ...PAPER[1]!, tasks: read }]) }),
    stored: content({
      conditions: mock([
        PAPER[0]!,
        { ...PAPER[1]!, tasks: [conventionTask(stored, [0, 1, 2, 3])] },
      ]),
    }),
  }).structure.mock?.sections[1]?.tasks?.[0]?.grading?.conventions;
}

const CODIFIER = [
  "3.3.4 Сила Лоренца",
  "3.4.1 Поток вектора магнитной индукции",
  "3.4.2 Явление электромагнитной индукции",
  "3.4.3 Закон электромагнитной индукции Фарадея",
  "3.4.4 ЭДС индукции в прямом проводнике",
  "3.4.5 Правило Ленца",
  "3.4.6 Индуктивность",
];

function syllabus(topics: string[], subject: Partial<Subject> = {}): Subject {
  const headings = [
    ["Магнитное поле", "3.3"],
    ["Электромагнитная индукция", "3.4"],
  ] as const;

  return {
    citation: CITATION,
    name: "Электродинамика",
    questions: null,
    topicGroups: headings.map(([name, prefix]) => ({
      name,
      topics: topics.filter((topic) => topic.startsWith(prefix)),
    })),
    topics,
    weight: null,
    ...subject,
  };
}

function readTopicsAgain({
  read,
  sourceHash,
  stored = [syllabus(CODIFIER)],
}: {
  read: Subject;
  sourceHash?: string;
  stored?: Subject[];
}) {
  const next = content({ sourceHash, subjects: [read] });

  const saved = keepStoredFacts({
    isCited: () => true,
    read: next,
    stored: content({ subjects: stored }),
  });

  return saved.structure.subjects[0];
}

const without = (...numbers: string[]) =>
  CODIFIER.filter((topic) => !numbers.some((number) => topic.startsWith(`${number} `)));

function scoringPart(name: string, questions: number) {
  return { citation: CITATION, maxPoints: null, minimum: null, name, qualifying: false, questions };
}

describe(keepStoredFacts, () => {
  it("fills what a re-read of the same notice missed part by part and task by task, keeping what it confirmed", () => {
    const scale = {
      fromPercent: null,
      max: 100,
      min: 0,
      name: "100-point scale",
      passScore: null,
      step: null,
    };

    const conditions = mock(PAPER);
    const stored = content({ conditions });

    const read = content({
      conditions: {
        ...conditions,
        scoring: { ...conditions.scoring, scale },
        sections: [
          { ...PAPER[0]!, minutes: null },
          {
            ...PAPER[1]!,
            tasks: [
              writtenTask("21", { grading: sheet([0, 1, 2, 3]) }),
              writtenTask("23", { grading: sheet() }),
            ],
          },
        ],
      },
    });

    const kept = keepStoredFacts({ isCited: () => true, read, stored }).structure.mock;

    expect(kept?.scoring.scale).toStrictEqual(scale);
    expect(kept?.sections[0]).toStrictEqual(PAPER[0]);

    expect(kept?.sections[1]?.tasks).toStrictEqual([
      writtenTask("21", { grading: sheet([0, 1, 2, 3]), key: "written-21", points: 3 }),
      writtenTask("23", { grading: sheet([0, 1, 2]), key: "written-23", points: 2 }),
      writtenTask("24", { grading: sheet(), key: "written-24", points: 3 }),
    ]);
  });

  it("gives a re-read's unnumbered task the stored tasks of its points and subjects, as many as it counts", () => {
    const tasks = [
      writtenTask("21", { grading: sheet(), key: "written-21", points: 3 }),
      writtenTask("22", { grading: sheet(), key: "written-22", points: 2, subjects: ["Optics"] }),
      writtenTask("23", { grading: sheet(), key: "written-23", points: 2, subjects: ["Heat"] }),
      writtenTask("24", { grading: sheet(), key: "written-24", points: 3 }),
    ];

    const pair = {
      count: 2,
      description: "Calculation tasks",
      grading: sheet([0, 1, 2]),
      points: 2,
      subjects: ["Heat", "Optics"],
    };

    const keptWith = (group: Task, storedTasks = tasks) =>
      keepStoredFacts({
        isCited: () => true,
        read: content({
          conditions: mock([
            PAPER[0]!,
            { ...PAPER[1]!, tasks: [writtenTask("21", { grading: sheet([0, 1, 2, 3]) }), group] },
          ]),
        }),
        stored: content({ conditions: mock([PAPER[0]!, { ...PAPER[1]!, tasks: storedTasks }]) }),
      }).structure.mock?.sections[1]?.tasks;

    const graded = writtenTask("21", {
      grading: sheet([0, 1, 2, 3]),
      key: "written-21",
      points: 3,
    });

    const levels = (task: Task) => ({ ...task, grading: sheet([0, 1, 2]) });

    expect(keptWith(pair)).toStrictEqual([graded, levels(tasks[1]!), levels(tasks[2]!), tasks[3]]);

    expect(keptWith({ ...pair, count: 3 })).toStrictEqual([graded, ...tasks.slice(1)]);
    expect(keptWith({ ...pair, subjects: ["Optics"] })).toStrictEqual([graded, ...tasks.slice(1)]);

    const unscored = [...tasks.slice(0, 3), { ...tasks[3]!, points: undefined }];

    expect(keptWith(pair, unscored)).toStrictEqual([graded, ...unscored.slice(1)]);
  });

  it("pairs parts only by kind, name and day in the same place, so reordered parts keep their own grading", () => {
    const [objective, written] = PAPER;
    const second = { ...written!, day: 2, name: "Paper 2" };
    const stored = content({ conditions: mock([objective!, written!, second]) });

    const read = content({
      conditions: mock([
        { ...objective!, minutes: null },
        { ...second, tasks: second.tasks?.map((task) => ({ ...task, grading: undefined })) },
        written!,
      ]),
    });

    expect(keepStoredFacts({ isCited: () => true, read, stored }).structure.mock).toBe(
      stored.structure.mock,
    );
  });

  it("keeps the stored scoring parts when a re-read of the same notice confirmed a day the stored reading's check refused", () => {
    const conditions = mock([{ ...PAPER[0]!, day: null }]);
    const parts = [scoringPart("Habilidades", 138), scoringPart("Información diagnóstica", 30)];

    const stored = content({
      conditions: { ...conditions, scoring: { ...conditions.scoring, parts } },
    });

    const read = content({
      conditions: {
        ...conditions,
        scoring: { ...conditions.scoring, parts: parts.slice(1) },
        sections: [PAPER[0]!],
      },
    });

    const kept = keepStoredFacts({ isCited: () => true, read, stored }).structure.mock;

    expect(kept?.sections[0]?.day).toBe(1);
    expect(kept?.scoring.parts).toStrictEqual(parts);
  });

  it("pairs parts of one name only by their days, even when a re-read confirmed none of them", () => {
    const morning = { ...PAPER[0]!, minutes: 90, questions: 60 };
    const afternoon = { ...PAPER[0]!, day: 2, minutes: 60, questions: 40 };
    const stored = content({ conditions: mock([morning, afternoon]) });

    const read = content({
      conditions: mock([
        { ...afternoon, day: null, minutes: null },
        { ...morning, day: null, minutes: null },
      ]),
    });

    const kept = keepStoredFacts({ isCited: () => true, read, stored }).structure.mock;

    expect(
      kept?.sections.map(({ minutes, questions }) => ({ minutes, questions })),
    ).not.toContainEqual({ minutes: 90, questions: 40 });
  });

  it("takes a re-read's corrected grading over a richer stored one with other maxima", () => {
    const corrected = {
      ...sheet([0, 1, 2]),
      criteria: [{ ...sheet([0, 1, 2]).criteria[0]!, points: 2 }],
    };

    const stored = content({ conditions: mock(PAPER) });

    const read = content({
      conditions: mock([
        PAPER[0]!,
        { ...PAPER[1]!, tasks: [writtenTask("21", { grading: corrected, points: 2 })] },
      ]),
    });

    const [task] =
      keepStoredFacts({ isCited: () => true, read, stored }).structure.mock?.sections[1]?.tasks ??
      [];

    expect(task?.grading).toStrictEqual(corrected);
  });

  it("keeps every stored criterion when a re-read of the same notice confirmed only some of them", () => {
    const full = {
      ...sheet(),
      criteria: [...sheet().criteria, { ...sheet().criteria[0]!, id: "notation", points: 1 }],
    };

    const stored = content({
      conditions: mock([
        PAPER[0]!,
        { ...PAPER[1]!, tasks: [writtenTask("21", { grading: full, points: 4 })] },
      ]),
    });

    const read = content({
      conditions: mock([
        PAPER[0]!,
        { ...PAPER[1]!, tasks: [writtenTask("21", { grading: sheet(), points: 4 })] },
      ]),
    });

    const [task] =
      keepStoredFacts({ isCited: () => true, read, stored }).structure.mock?.sections[1]?.tasks ??
      [];

    expect(task?.grading).toStrictEqual(full);
  });

  it("keeps a re-read's confirmed levels and the conventions both readings of the same notice confirmed", () => {
    const rules = [
      "Units count.",
      "Steps count.",
      "Ratios count.",
      "Signs count.",
      "Graphs count.",
    ];

    const [units, ...others] = rules.map((text) => convention(text));
    const shared = others.map((rule) => ({ ...rule, citation: CITATION }));

    const grading = (conventions: Sheet["conventions"], awards?: number[]) =>
      writtenTask("21", { grading: { ...sheet(awards), conventions }, points: 3 });

    const kept = keepStoredFacts({
      isCited: () => true,
      read: content({
        conditions: mock([PAPER[0]!, { ...PAPER[1]!, tasks: [grading([units!], [0, 1, 2, 3])] }]),
      }),
      stored: content({
        conditions: mock([PAPER[0]!, { ...PAPER[1]!, tasks: [grading([...shared, units!])] }]),
      }),
    }).structure.mock?.sections[1]?.tasks?.[0]?.grading;

    expect(kept).toStrictEqual({ ...sheet([0, 1, 2, 3]), conventions: [units, ...shared] });
  });

  describe("conventions", () => {
    const plain = convention(
      "Form of the formula doesn't matter. A formula outside the list counts as a missing one.",
    );

    const full = convention(
      "Form of the formula doesn't matter (for example: Q = cm∆T). A formula outside the list counts as a missing one.",
    );

    const named = convention("A description names each new quantity.");
    const standard = convention("New quantities with standard symbols need none.");

    const units = convention(
      "A description names each new quantity. New quantities with standard symbols need none.",
    );

    it("keeps a rule once, in its fullest wording, when readings quote it without its example or one of its sentences", () => {
      const stored = [full, plain, standard];

      expect(
        keepConventions({ read: [conventionTask([plain, units], [0, 1, 2, 3])], stored }),
      ).toStrictEqual([full, units]);

      expect(keepConventions({ read: [writtenTask("21", { points: 3 })], stored })).toStrictEqual([
        full,
        standard,
      ]);

      expect(keepConventions({ read: [], stored: [named, standard, units] })).toStrictEqual([
        units,
      ]);
    });

    it("keeps a rule once when a reading's quote stops before its example, without the final stop", () => {
      const cut = convention("Form of the formula doesn't matter");

      expect(keepConventions({ read: [], stored: [cut, full] })).toStrictEqual([full]);
    });

    it("keeps a general rule beside its exception, and each accepted formula", () => {
      const stored = [
        convention("Ignore spelling errors."),
        convention("Do not ignore spelling errors in proper names."),
        convention("Ignore spelling errors (except in proper names)."),
        convention("Accept ΔU = Q + W."),
        convention("Accept ΔU = Q − W."),
      ];

      expect(keepConventions({ read: [], stored })).toStrictEqual(stored);
    });
  });

  it("keeps an adaptive exam adaptive when a re-read of the same notice didn't confirm it", () => {
    const stored = content({ conditions: { ...mock(PAPER), adaptive: true } });
    const read = content({ conditions: mock([{ ...PAPER[0]!, minutes: null }, PAPER[1]!]) });

    expect(keepStoredFacts({ isCited: () => true, read, stored }).structure.mock?.adaptive).toBe(
      true,
    );
  });

  it("keeps the keys of unnumbered essays carried from the stored mock when the rest of it changes", () => {
    const stored = content({ conditions: mock([LISTENING, WRITING]) });
    const conditions = mock([LISTENING, { ...WRITING, tasks: [] }]);
    const scale = { fromPercent: null, max: 100, min: 0, name: null, passScore: null, step: null };

    const read = content({
      conditions: { ...conditions, scoring: { ...conditions.scoring, scale } },
    });

    const merged = mergeBlueprintContent({
      current: stored,
      next: keepStoredFacts({ isCited: () => true, read, stored }),
    });

    expect(merged.content.structure.mock?.scoring.scale).toStrictEqual(scale);

    expect(
      merged.content.structure.mock?.sections[1]?.tasks?.map((task) => task.key),
    ).toStrictEqual(["written-a", "written-b"]);
  });

  it("keeps a re-read's own values where both readings of the same notice state one", () => {
    const stored = content({ conditions: mock(PAPER) });
    const read = content({ conditions: mock([{ ...PAPER[0]!, minutes: 240 }, PAPER[1]!]) });

    expect(
      keepStoredFacts({ isCited: () => true, read, stored }).structure.mock?.sections[0]?.minutes,
    ).toBe(240);
  });

  it("takes the grading as read when a document read beside an unchanged notice changed", () => {
    const stored = content({
      conditions: unitsPaper([unitsRule("Units are optional."), sheet().criteria[0]!]),
    });

    const criteria = (annexHashes: Record<string, string>) => {
      const read = content({
        annexHashes,
        conditions: unitsPaper([unitsRule("Units are required.")]),
      });

      const kept = keepStoredFacts({ isCited: () => false, read, stored });
      const task = kept.structure.mock?.sections[1]?.tasks?.[0];
      return task?.grading?.criteria.map(({ text }) => text);
    };

    expect(criteria({ "annex-1": "annex-hash-1" })).toStrictEqual([
      "Units are optional.",
      "Solution",
    ]);

    expect(criteria({ "annex-1": "annex-hash-2" })).toStrictEqual(["Units are required."]);
    expect(criteria({ "annex-2": "annex-hash-1" })).toStrictEqual(["Units are required."]);

    expect(criteria({ "annex-1": "annex-hash-1", "annex-2": "annex-hash-2" })).toStrictEqual([
      "Units are required.",
    ]);
  });

  it("takes nothing unchecked from a reading whose documents are unknown", () => {
    const stored = content({ conditions: unitsPaper([unitsRule("Units are optional.")]) });
    const read = content({ conditions: unitsPaper([unitsRule("Units are required.")]) });
    const unknown = { ...stored, edition: { ...stored.edition, annexHashes: undefined } };

    expect(
      keepStoredFacts({ isCited: () => false, read, stored: unknown }).structure.mock,
    ).toStrictEqual(read.structure.mock);
  });

  it("keeps the stored mock whole when a re-read of the same notice confirmed less of it", () => {
    const stored = content({ conditions: mock([LISTENING, WRITING]) });

    const read = content({
      conditions: mock([{ ...LISTENING, minutes: null, tasks: LISTENING.tasks?.slice(0, 1) }]),
    });

    expect(keepStoredFacts({ isCited: () => false, read, stored }).structure.mock).toBe(
      stored.structure.mock,
    );
  });

  it("takes a re-read of the same notice that confirmed as much or more, corrections included", () => {
    const stored = content({ conditions: mock([LISTENING]) });
    const corrected = content({ conditions: mock([{ ...LISTENING, minutes: 60 }]) });

    expect(
      keepStoredFacts({ isCited: () => false, read: corrected, stored }).structure.mock,
    ).toStrictEqual(corrected.structure.mock);
  });

  it("counts a conversion chart as one fact when comparing two readings of the same notice", () => {
    const scale = { fromPercent: null, max: 5, min: 2, name: null, passScore: 3, step: 1 };
    const conditions = mock([LISTENING]);
    const table = { citations: [CITATION], scores: [2, 2, 3, 4, 5], year: 2027 };

    const stored = content({
      conditions: { ...conditions, scoring: { ...conditions.scoring, scale: { ...scale, table } } },
    });

    const read = content({
      conditions: { ...conditions, scoring: { ...conditions.scoring, relative: true, scale } },
    });

    expect(keepStoredFacts({ isCited: () => false, read, stored }).structure.mock).toStrictEqual(
      read.structure.mock,
    );
  });

  it("keeps both essays when a re-read of the same notice found only one", () => {
    const formats = [format("essay", "Letter"), format("essay", "Report")];
    const stored = content({ formats });
    const read = content({ formats: [format("essay", "Letter")] });

    expect(keepStoredFacts({ isCited: () => false, read, stored }).structure.formats).toBe(formats);
  });

  it("keeps the keys of written tasks taken from the stored mock, so saved answers still match", () => {
    const stored = content({ conditions: mock([LISTENING, WRITING]) });
    const read = content({ conditions: mock([LISTENING]) });

    const merged = mergeBlueprintContent({
      current: stored,
      next: keepStoredFacts({ isCited: () => true, read, stored }),
    });

    expect(merged.changes).toStrictEqual([]);

    expect(
      merged.content.structure.mock?.sections[1]?.tasks?.map((task) => task.key),
    ).toStrictEqual(["written-a", "written-b"]);
  });

  it("keeps a changed notice's left-out kind only while its passage is still there, and its mock as read", () => {
    const stored = content({
      conditions: mock([LISTENING]),
      formats: [format("multipleChoice", "Test"), format("essay", "Letter")],
    });

    const read = content({
      conditions: mock([{ ...LISTENING, minutes: null }]),
      formats: [format("multipleChoice", "Zamknięte")],
      sourceHash: "hash-2",
    });

    const quoted = keepStoredFacts({ isCited: () => true, read, stored });
    const silent = keepStoredFacts({ isCited: () => false, read, stored });

    expect(quoted.structure.formats.map((item) => item.description)).toStrictEqual([
      "Zamknięte",
      "Letter",
    ]);

    expect(silent.structure.formats).toBe(read.structure.formats);
    expect(quoted.structure.mock).toBe(read.structure.mock);
  });

  it("keeps omitted sittings when the same notice marks only one of them provisional", () => {
    const confirmed = ["2027-01-15", "2027-01-16", "2027-01-21"];
    const stored = content({ dates: [...confirmed, "2027-02-10"], oneDatePerCandidate: true });
    const read: BlueprintContent = content({ dates: ["2027-01-15"], oneDatePerCandidate: false });
    read.edition.expectedFrom = { dates: content({ dates: ["2027-02-10"] }).edition.dates };

    const next = keepStoredFacts({ isCited: () => true, read, stored });
    const saved = mergeBlueprintContent({ current: stored, next }).content;

    expect(saved.edition.dates.map((day) => day.date)).toStrictEqual(confirmed);
    expect(saved.edition.expectedFrom).toStrictEqual(read.edition.expectedFrom);
    expect(saved.edition.oneDatePerCandidate).toBe(true);
  });

  it("keeps whether candidates sit one date with the test dates it keeps from the stored reading", () => {
    const stored = content({
      dates: ["2027-01-15", "2027-01-16", "2027-01-21"],
      oneDatePerCandidate: true,
    });

    const withoutDates = content({ oneDatePerCandidate: false });
    const withDates = content({ dates: ["2027-01-15"], oneDatePerCandidate: false });

    const restored = keepStoredFacts({ isCited: () => true, read: withoutDates, stored });
    const reread = keepStoredFacts({ isCited: () => true, read: withDates, stored });
    const saved = mergeBlueprintContent({ current: stored, next: restored }).content;

    expect(restored.edition.dates).toStrictEqual(stored.edition.dates);
    expect(saved.edition.oneDatePerCandidate).toBe(true);
    expect(reread.edition.oneDatePerCandidate).toBe(true);
  });

  describe("topics", () => {
    it("keeps a syllabus item a re-read of the same notice skipped between two it copied", () => {
      const subject = readTopicsAgain({ read: syllabus(without("3.4.4")) });

      expect(subject?.topics).toStrictEqual(CODIFIER);
      expect(subject?.topicGroups?.[1]?.topics).toStrictEqual(CODIFIER.slice(1));
    });

    it("puts a skipped heading's first item back under its own heading", () => {
      const subject = readTopicsAgain({ read: syllabus(without("3.4.1")) });

      expect(subject?.topicGroups?.map((group) => group.topics)).toStrictEqual([
        CODIFIER.slice(0, 1),
        CODIFIER.slice(1),
      ]);
    });

    it("puts skipped items back in their numbers' order", () => {
      const subject = readTopicsAgain({
        read: syllabus(without("3.4.4")),
        stored: [syllabus(without("3.4.3"))],
      });

      expect(subject?.topics).toStrictEqual(CODIFIER);

      const both = readTopicsAgain({
        read: syllabus(without("3.4.3", "3.4.4")),
        stored: [syllabus(without("3.4.3"))],
      });

      expect(both?.topics).toStrictEqual(without("3.4.3"));
    });

    it("lets a re-read drop stored items past either end of what it copied", () => {
      const middle = CODIFIER.slice(2, 5);

      expect(readTopicsAgain({ read: syllabus(middle) })?.topics).toStrictEqual(middle);
    });

    it("lets a re-read drop a stored line that isn't the next item, such as a page header", () => {
      const withHeader = [
        ...CODIFIER.slice(0, 3),
        "2027 Экзаменационная работа",
        ...CODIFIER.slice(3),
      ];

      const subject = readTopicsAgain({ read: syllabus(CODIFIER), stored: [syllabus(withHeader)] });

      expect(subject?.topics).toStrictEqual(CODIFIER);
    });

    it("keeps nothing twice when a re-read copied the item without its number", () => {
      const unnumbered = CODIFIER.map((topic) => topic.replace("3.4.4 ", ""));

      expect(readTopicsAgain({ read: syllabus(unnumbered) })?.topics).toStrictEqual(unnumbered);
    });

    it("takes the topics as read when each heading numbers its items anew", () => {
      const sciences = [
        "1 Cinemática",
        "2 Óptica",
        "3 Ondas",
        "1 Átomos",
        "2 Moléculas",
        "3 Reações",
      ];

      const read = sciences.filter((topic) => topic !== "2 Óptica");
      const subject = readTopicsAgain({ read: syllabus(read), stored: [syllabus(sciences)] });

      expect(subject?.topics).toStrictEqual(read);
    });

    it("takes nothing from a subject of the same name another role sits", () => {
      const stored = [
        syllabus(CODIFIER, { onlyFor: ["Contabilidade"] }),
        syllabus(without("3.4.4"), { onlyFor: ["Judiciária"] }),
      ];

      const read = syllabus(without("3.4.4"), { onlyFor: ["Judiciária"] });

      expect(readTopicsAgain({ read, stored })?.topics).toStrictEqual(without("3.4.4"));
    });

    it("takes the topics as read when the notice changed", () => {
      const read = syllabus(without("3.4.4"));

      expect(readTopicsAgain({ read, sourceHash: "hash-2" })?.topics).toStrictEqual(
        without("3.4.4"),
      );
    });
  });
});
