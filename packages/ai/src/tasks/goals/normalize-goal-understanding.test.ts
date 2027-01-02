import { describe, expect, it } from "vitest";
import { normalizeGoalUnderstanding } from "./normalize-goal-understanding";
import { type RawGoalUnderstanding } from "./understood-goal";

type RawUnderstoodGoal = RawGoalUnderstanding["goals"][number];

const TODAY = "2026-09-26";

function rawGoal(overrides: Partial<RawUnderstoodGoal> = {}): RawUnderstoodGoal {
  return {
    breadth: null,
    classTest: false,
    contentCountry: "",
    countryDependent: false,
    examCountries: [],
    examDay: null,
    examMonth: null,
    examName: "",
    examNotBooked: false,
    examOption: "",
    examSubjects: [],
    examTarget: null,
    examYear: null,
    institution: "",
    kind: "learn",
    languageFocus: null,
    level: "",
    nativeLanguage: "",
    ownLevel: null,
    purpose: null,
    reason: "",
    role: "",
    subject: "Quantum physics",
    subjectIsDiscipline: false,
    targetCourse: "",
    targetDate: "",
    targetLanguage: "",
    targetPosition: "",
    targetScore: "",
    title: "Understand quantum physics",
    weakTopics: [],
    ...overrides,
  };
}

function raw(overrides: Partial<RawGoalUnderstanding> = {}): RawGoalUnderstanding {
  return {
    choices: [],
    goals: [rawGoal()],
    instrument: "",
    question: "",
    route: "goals",
    ...overrides,
  };
}

function readGoals(goals: RawUnderstoodGoal[]) {
  return normalizeGoalUnderstanding({ raw: raw({ goals }), today: TODAY });
}

function readWithIntent(
  materialIntent: "exam" | "understand",
  kind: "exam" | "language" | "learn",
) {
  return normalizeGoalUnderstanding({
    materialIntent,
    raw: raw({
      goals: [rawGoal({ examName: "Unit test", kind, targetLanguage: "es" }), rawGoal()],
    }),
    today: TODAY,
  });
}

describe(normalizeGoalUnderstanding, () => {
  it.each([
    { expected: "conversational", kind: "language", level: "A2", ownLevel: "basic" },
    { expected: "advanced", kind: "language", level: "C1", ownLevel: null },
    { expected: "conversational", kind: "language", level: "a bit", ownLevel: "conversational" },
    { expected: "basic", kind: "learn", level: "a bit", ownLevel: "conversational" },
  ] as const)(
    "reads $level for a $kind goal as $expected",
    ({ expected, kind, level, ownLevel }) => {
      expect(readGoals([rawGoal({ kind, level, ownLevel, targetLanguage: "es" })])).toMatchObject({
        goals: [{ ownLevel: expected }],
      });
    },
  );

  it("keeps the missing exam identity for the learner to add before exam lookup", () => {
    const reading = raw({ choices: [], goals: [], question: "Which exam?", route: "unclear" });

    expect(normalizeGoalUnderstanding({ raw: reading, today: TODAY })).toStrictEqual({
      choices: [],
      question: "Which exam?",
      route: "unclear",
    });
  });

  it("keeps the exam subjects a goal names and drops them from other goals", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({
            examName: "SAT",
            examSubjects: [" math ", "reading", "math", ""],
            kind: "exam",
          }),
          rawGoal({ examName: "SAT", examSubjects: [], kind: "exam" }),
          rawGoal({ examSubjects: ["algebra"] }),
        ],
      }),
      today: TODAY,
    });

    expect(result).toMatchObject({
      goals: [
        { examSubjects: ["math", "reading"] },
        { examSubjects: undefined },
        { examSubjects: undefined },
      ],
    });
  });

  it("keeps a deadline only for an exam", () => {
    const targetDate = "2027-01-01";

    expect(
      readGoals([rawGoal({ targetDate }), rawGoal({ kind: "exam", targetDate })]),
    ).toMatchObject({ goals: [{ targetDate: undefined }, { targetDate }] });
  });

  it("keeps what an exam goal said and leaves the rest undefined", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({
            examName: "ENEM",
            examYear: 2026,
            kind: "exam",
            purpose: "deep",
            subject: "ENEM",
            targetCourse: "Nursing",
            title: "Pass the 2026 ENEM",
          }),
        ],
      }),
      today: TODAY,
    });

    expect(result).toStrictEqual({
      goals: [
        expect.objectContaining({
          examName: "ENEM",
          examYear: 2026,
          kind: "exam",
          purpose: undefined,
          targetCourse: "Nursing",
          targetDate: undefined,
          title: "Pass the 2026 ENEM",
        }),
      ],
      route: "goals",
    });
  });

  it("keeps how much a learn goal asks for, and no other goal's", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({ breadth: "bounded", kind: "learn" }),
          rawGoal({ breadth: "bounded", examName: "ENEM", kind: "exam", title: "Pass the ENEM" }),
        ],
      }),
      today: TODAY,
    });

    expect(result.route === "goals" && result.goals.map((goal) => goal.breadth)).toStrictEqual([
      "bounded",
      undefined,
    ]);
  });

  it("keeps whether a language goal asks to speak with people, and no other goal's", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({
            kind: "language",
            languageFocus: "conversation",
            targetLanguage: "es",
            title: "Speak Spanish",
          }),
          rawGoal({ kind: "learn", languageFocus: "conversation", title: "Learn cooking" }),
        ],
      }),
      today: TODAY,
    });

    expect(
      result.route === "goals" && result.goals.map((goal) => goal.languageFocus),
    ).toStrictEqual(["conversation", undefined]);
  });

  it("keeps the month the learner named for an exam, only a real one, and only for exams", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({ examMonth: 3, examName: "OAB", examYear: 2027, kind: "exam" }),
          rawGoal({ examMonth: 13, examName: "ENEM", kind: "exam" }),
          rawGoal({ examMonth: 3 }),
        ],
      }),
      today: TODAY,
    });

    expect(
      result.route === "goals" ? result.goals.map((goal) => goal.examMonth) : null,
    ).toStrictEqual([3, undefined, undefined]);
  });

  it("keeps what an exam's learner aims for beyond passing and how its day is set, only for exams", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({ examDay: "booked", examName: "GMAT", examTarget: "score", kind: "exam" }),
          rawGoal({ examName: "OAB", examTarget: null, kind: "exam" }),
          rawGoal({ examDay: "booked", examTarget: "score" }),
        ],
      }),
      today: TODAY,
    });

    expect(
      result.route === "goals"
        ? result.goals.map(({ examDay, examTarget }) => ({ examDay, examTarget }))
        : null,
    ).toStrictEqual([
      { examDay: "booked", examTarget: "score" },
      { examDay: undefined, examTarget: undefined },
      { examDay: undefined, examTarget: undefined },
    ]);
  });

  it("never names a class test as a public exam, so nothing treats a school term's name as one", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({
            classTest: true,
            examDay: "official",
            examName: "기말고사",
            examSubjects: ["국어", "수학", "영어"],
            examTarget: "score",
            kind: "exam",
            subject: "기말고사",
          }),
          rawGoal({ classTest: false, examDay: "official", examName: "수능", kind: "exam" }),
        ],
      }),
      today: TODAY,
    });

    expect(result).toMatchObject({
      goals: [
        {
          classTest: true,
          examDay: undefined,
          examName: undefined,
          examSubjects: ["국어", "수학", "영어"],
          examTarget: undefined,
          subject: "기말고사",
        },
        { classTest: undefined, examDay: "official", examName: "수능" },
      ],
    });
  });

  it("drops past or invalid dates", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({ kind: "exam", targetDate: "2026-01-10" }),
          rawGoal({ kind: "exam", targetDate: "2027-13-45" }),
          rawGoal({ kind: "exam", targetDate: "2027-06-31" }),
        ],
      }),
      today: TODAY,
    });

    expect(result.route === "goals" && result.goals.map((goal) => goal.targetDate)).toStrictEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("gives the main goal the kind the learner chose for their material", () => {
    expect(readWithIntent("exam", "learn")).toMatchObject({
      goals: [{ examName: "Unit test", kind: "exam" }, { kind: "learn" }],
    });

    expect(readWithIntent("understand", "exam")).toMatchObject({
      goals: [{ examName: undefined, kind: "learn" }, { kind: "learn" }],
    });

    expect(readWithIntent("understand", "language")).toMatchObject({
      goals: [{ kind: "language" }, {}],
    });
  });

  it("drops language goals without a language and keeps at most three goals", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({ kind: "language", targetLanguage: "", title: "Speak better" }),
          rawGoal({
            kind: "language",
            nativeLanguage: "es",
            targetLanguage: "en",
            title: "English",
          }),
          rawGoal({ title: "Two" }),
          rawGoal({ title: "Three" }),
          rawGoal({ title: "Four" }),
        ],
      }),
      today: TODAY,
    });

    expect(result.route === "goals" && result.goals.map((goal) => goal.title)).toStrictEqual([
      "English",
      "Two",
    ]);
  });

  it("stores Mandarin under the same code as Chinese", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [rawGoal({ kind: "language", nativeLanguage: "pt-BR", targetLanguage: "cmn" })],
      }),
      today: TODAY,
    });

    expect(result).toMatchObject({ goals: [{ nativeLanguage: "pt", targetLanguage: "zh" }] });
  });

  it("keeps the country a language goal names, and drops one its language doesn't list", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({ kind: "language", targetLanguage: "es-AR", title: "Argentine Spanish" }),
          rawGoal({ kind: "language", targetLanguage: "pt-JP", title: "Portuguese" }),
          rawGoal({ examName: "IELTS", kind: "exam", targetLanguage: "en-GB", title: "IELTS" }),
        ],
      }),
      today: TODAY,
    });

    expect(result).toMatchObject({
      goals: [
        { targetLanguage: "es", targetRegion: "AR" },
        { targetLanguage: "pt", targetRegion: undefined },
        { targetLanguage: "en", targetRegion: undefined },
      ],
    });
  });

  it("keeps the script a Serbian goal names, so creating the goal saves it", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({ kind: "language", targetLanguage: "sr-Latn", title: "Serbian" }),
          rawGoal({ kind: "language", targetLanguage: "sr", title: "Serbian" }),
        ],
      }),
      today: TODAY,
    });

    expect(result).toMatchObject({
      goals: [{ targetLanguage: "sr-Latn" }, { targetLanguage: "sr" }],
    });
  });

  it("keeps a learn or exam goal's country only as a real code", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({ contentCountry: " de ", countryDependent: true, title: "Impostos" }),
          rawGoal({ contentCountry: "ZZ", countryDependent: true, title: "Finanças" }),
          rawGoal({
            contentCountry: "ca",
            countryDependent: true,
            examName: "PPL",
            kind: "exam",
            title: "Pilot licence",
          }),
        ],
      }),
      today: TODAY,
    });

    expect(result).toMatchObject({
      goals: [
        { contentCountry: "DE", countryDependent: true },
        { contentCountry: undefined, countryDependent: true },
        { contentCountry: "CA", countryDependent: true },
      ],
    });
  });

  it("offers an exam's likely countries only while the app still asks whose it is", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({
            countryDependent: true,
            examCountries: [" pl", "AT", "pl", "ZZ"],
            examName: "Matura",
            kind: "exam",
            title: "Matura",
          }),
          rawGoal({
            contentCountry: "PL",
            countryDependent: true,
            examCountries: ["PL", "AT"],
            examName: "Matura",
            kind: "exam",
            title: "Polish Matura",
          }),
          rawGoal({ countryDependent: true, examCountries: ["DE"], title: "Steuern" }),
        ],
      }),
      today: TODAY,
    });

    expect(result).toMatchObject({
      goals: [
        { contentCountry: undefined, examCountries: ["PL", "AT"] },
        { contentCountry: "PL", examCountries: undefined },
        { contentCountry: undefined, examCountries: undefined },
      ],
    });
  });

  it("keeps one listed country as a choice to offer, never as the exam's country", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({
            countryDependent: true,
            examCountries: ["pl"],
            examName: "Matura",
            kind: "exam",
            title: "Matura",
          }),
        ],
      }),
      today: TODAY,
    });

    expect(result).toMatchObject({
      goals: [{ contentCountry: undefined, countryDependent: true, examCountries: ["PL"] }],
    });
  });

  it("never asks whose a test the learner's own teacher sets is", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [rawGoal({ classTest: true, countryDependent: true, kind: "exam", title: "Quiz" })],
      }),
      today: TODAY,
    });

    expect(result).toMatchObject({ goals: [{ countryDependent: false }] });
  });

  it("keeps the discipline mark only on learn goals", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({ subjectIsDiscipline: true, title: "Hipofertilidade" }),
          rawGoal({ subjectIsDiscipline: false, title: "Fazer pão" }),
          rawGoal({ examName: "OAB", kind: "exam", subjectIsDiscipline: true, title: "OAB" }),
        ],
      }),
      today: TODAY,
    });

    expect(result).toMatchObject({
      goals: [
        { subjectIsDiscipline: true },
        { subjectIsDiscipline: false },
        { subjectIsDiscipline: false },
      ],
    });
  });

  it("drops the country named with an exam that is the same everywhere", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({
            contentCountry: "KE",
            countryDependent: false,
            examName: "SAT",
            kind: "exam",
            title: "SAT",
          }),
        ],
      }),
      today: TODAY,
    });

    expect(result).toMatchObject({
      goals: [{ contentCountry: undefined, countryDependent: false }],
    });
  });

  it("never gives a language a country or marks it as waiting for one", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({
            contentCountry: "US",
            countryDependent: true,
            kind: "language",
            targetLanguage: "en",
            title: "En",
          }),
        ],
      }),
      today: TODAY,
    });

    expect(result).toMatchObject({
      goals: [{ contentCountry: undefined, countryDependent: false }],
    });
  });

  it("keeps an exam's stated option and not-booked reading only on exam goals", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({
            examDay: "booked",
            examName: "FE",
            examNotBooked: true,
            examOption: " Mechanical ",
            kind: "exam",
            title: "FE",
          }),
          rawGoal({ examNotBooked: true, examOption: "Mechanical", title: "Mechanics" }),
        ],
      }),
      today: TODAY,
    });

    expect(result).toMatchObject({
      goals: [
        { examNotBooked: true, examOption: "Mechanical" },
        { examNotBooked: undefined, examOption: undefined },
      ],
    });
  });

  it("reads a booked exam with a date, or an official one, as not waiting for a booking", () => {
    const result = normalizeGoalUnderstanding({
      raw: raw({
        goals: [
          rawGoal({
            examDay: "booked",
            examName: "IELTS",
            examNotBooked: true,
            kind: "exam",
            targetDate: "2026-12-01",
            title: "IELTS",
          }),
          rawGoal({
            examDay: "official",
            examName: "ENEM",
            examNotBooked: true,
            kind: "exam",
            title: "ENEM",
          }),
        ],
      }),
      today: TODAY,
    });

    expect(
      result.route === "goals" && result.goals.map((goal) => goal.examNotBooked),
    ).toStrictEqual([undefined, undefined]);
  });

  it("asks for more when nothing usable is left", () => {
    expect(
      normalizeGoalUnderstanding({ raw: raw({ goals: [rawGoal({ title: "  " })] }), today: TODAY }),
    ).toStrictEqual({ choices: [], question: "", route: "unclear" });

    expect(
      normalizeGoalUnderstanding({ raw: raw({ question: "", route: "explain" }), today: TODAY }),
    ).toStrictEqual({ choices: [], question: "", route: "unclear" });
  });

  it("keeps a long title, name or question whole, since the card shows it and saving takes it", () => {
    const long =
      "Multivariable calculus, vector calculus and differential geometry, learned visually and from first principles, to read papers";

    const goals = readGoals([rawGoal({ displayName: long, title: long })]);

    const explanation = normalizeGoalUnderstanding({
      raw: raw({ question: long, route: "explain" }),
      today: TODAY,
    });

    expect(goals.route === "goals" && goals.goals[0]).toMatchObject({
      displayName: long,
      title: long,
    });

    expect(explanation).toStrictEqual({ question: long, route: "explain" });
  });

  it("returns only what each other route needs", () => {
    expect(
      normalizeGoalUnderstanding({
        raw: raw({ question: "How a microwave works", route: "explain" }),
        today: TODAY,
      }),
    ).toStrictEqual({ question: "How a microwave works", route: "explain" });

    expect(
      normalizeGoalUnderstanding({
        raw: raw({ instrument: "guitar", route: "instrument" }),
        today: TODAY,
      }),
    ).toStrictEqual({ instrument: "guitar", route: "instrument" });

    expect(
      normalizeGoalUnderstanding({ raw: raw({ route: "unsafe" }), today: TODAY }),
    ).toStrictEqual({ route: "unsafe" });
  });
});
