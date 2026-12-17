import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { assert, describe, expect, it } from "vitest";
import { toKeptFacts } from "./blueprint-kept";
import { toWrittenGrading, writtenRuleFacts } from "./blueprint-written-facts";

type Task = NonNullable<BlueprintExtraction["mock"]>["sections"][number]["tasks"][number];
type Grading = NonNullable<Task["grading"]>;

const FULL_SOLUTION =
  "Full solution: the answer states every law it uses (laws and formulas)1; introduces each symbol, draws the forces on the body, carries out every transformation needed and gives the right answer with its units";

const DRAWN_SOLUTION =
  "Full solution: the answer states every law it uses, draws a diagram of every force and gives the right answer with its units";

const EXPANSION =
  "Expand (x + y)2 fully, showing each term and the coefficient of every power of x and y";

const REPEATED_ENDING =
  "The answer states all relevant laws and correctly defines every symbol used in the calculation; the correct answer without working earns no credit; all steps must support the correct answer";

const LISTED_SOLUTION =
  "Full answer, which includes: the laws it needs are written down; every new symbol is described; the transformations lead to the right number; the right answer is given with its units";

const VOLTAGE_SOLUTION =
  "Full solution: the answer states every law it uses, works out the voltage across every resistor in the circuit, checks the current through each branch and gives the right answer with its units";

const FORCE_SOLUTION =
  "Full solution: the answer states every law it uses, draws the force diagram with every force on each body, names the frame of reference and gives the right answer with its units";

const LINES = {
  argument: "Argument (0–4 marks): how well the essay supports its position.",
  argumentDrawn: `${DRAWN_SOLUTION} | 3 |`,
  argumentExpansion: `${EXPANSION} | 2 |`,
  argumentFour: "4 marks: a clear position supported by two developed reasons.",
  argumentLong: `${FULL_SOLUTION} | 2 |`,
  argumentRepeated: `${REPEATED_ENDING} | 2 |`,
  argumentTwo: "2 marks: a position with one undeveloped reason.",
  argumentZero: "0 marks: no position is taken.",
  average: "The essay mark is the mean of the two criteria, given in half marks.",
  cap: "An essay that ignores the set question scores at most 1 mark for Argument.",
  convention: "Quoting the source text without comment earns no credit.",
  criterionTwo: `Criterion 2 | ${DRAWN_SOLUTION}, and every symbol is described | 3 |`,
  criterionTwoListed: `${LISTED_SOLUTION} | 2 |`,
  heading: "Criterion 3 |",
  headingForce: `${FORCE_SOLUTION} | 2 |`,
  headingVoltage: `${VOLTAGE_SOLUTION} | 2 |`,
  language: "Language (0–4 marks): accuracy and range of vocabulary and grammar.",
  rounding: "Marks are rounded down to the nearest half mark.",
  zero: "A blank answer scores 0.",
  zeroConduct: "Candidates who sign the answer sheet are disqualified.",
};

const DOCUMENTS = [{ sourceId: "guide", text: Object.values(LINES).join("\n") }];

function rule(passage: string) {
  return { document: 1, passage, text: passage };
}

function award({ passage, points }: { passage: string; points: number }) {
  return { ...rule(passage), count: null, points, pointsHigh: null };
}

function sheet(overrides: Partial<Grading> = {}): Grading {
  return {
    combination: null,
    conventions: [],
    criteria: [
      {
        ...rule(LINES.argument),
        awards: [
          award({ passage: LINES.argumentZero, points: 0 }),
          award({ passage: LINES.argumentTwo, points: 2 }),
          award({ passage: LINES.argumentFour, points: 4 }),
        ],
        id: "argument",
        parts: [],
        points: 4,
        weight: null,
      },
      { ...rule(LINES.language), awards: [], id: "language", parts: [], points: 4, weight: null },
    ],
    deductions: [],
    language: null,
    limits: [],
    rounding: null,
    zeroing: [{ ...rule(LINES.zero), kinds: ["blank"], maxLines: null }],
    ...overrides,
  };
}

function task(grading: Grading): Task {
  return {
    count: 1,
    description: "the essay",
    grading,
    handwritten: null,
    lines: null,
    officialIdentifier: null,
    passages: [{ document: 1, passage: LINES.argument }],
    plays: null,
    points: 8,
  };
}

const ID = "mock.sections.0.tasks.0";

function keep({
  grading,
  unsupported = [],
}: {
  grading: Grading;
  unsupported?: string[];
}): ReturnType<typeof toWrittenGrading> {
  const facts = writtenRuleFacts({ documents: DOCUMENTS, id: ID, task: task(grading) });
  const dropped = new Set(unsupported.map((key) => `${ID}.grading.${key}`));

  const kept = toKeptFacts({
    facts,
    supportedIds: facts.map(({ id }) => id).filter((id) => !dropped.has(id)),
  });

  return toWrittenGrading({ grading, id: ID, kept });
}

function statements(grading: Grading): Map<string, string> {
  const facts = writtenRuleFacts({ documents: DOCUMENTS, id: ID, task: task(grading) });
  return new Map(facts.map(({ id, statement }) => [id.replace(`${ID}.grading.`, ""), statement]));
}

describe("citing a written task's scoring sheet", () => {
  it("keeps a board's scale with each level's points and descriptor", () => {
    const kept = keep({ grading: sheet() });

    expect(kept?.criteria[0]?.awards).toStrictEqual([
      {
        citation: { passage: LINES.argumentZero, sourceId: "guide" },
        points: 0,
        text: LINES.argumentZero,
      },
      {
        citation: { passage: LINES.argumentTwo, sourceId: "guide" },
        points: 2,
        text: LINES.argumentTwo,
      },
      {
        citation: { passage: LINES.argumentFour, sourceId: "guide" },
        points: 4,
        text: LINES.argumentFour,
      },
    ]);

    expect(kept?.criteria[1]).toStrictEqual({
      citation: { passage: LINES.language, sourceId: "guide" },
      id: "language",
      points: 4,
      text: LINES.language,
    });

    expect(kept?.totalSuppressed).toBeUndefined();
  });

  it("keeps a weighted mean, its step, a cap and a rounding rule when each is cited", () => {
    const kept = keep({
      grading: sheet({
        combination: { ...rule(LINES.average), method: "mean", step: 0.5 },
        conventions: [rule(LINES.convention)],
        criteria: sheet().criteria.map((criterion) => ({ ...criterion, weight: 2 })),
        limits: [{ ...rule(LINES.cap), criteria: ["argument"], max: 1 }],
        rounding: { ...rule(LINES.rounding), mode: "down", stage: "total", step: 0.5 },
      }),
    });

    expect(kept).toMatchObject({
      combination: { method: "mean", step: 0.5, text: LINES.average },
      conventions: [{ text: LINES.convention }],
      criteria: [{ weight: 2 }, { weight: 2 }],
      limits: [{ criteria: ["argument"], max: 1, text: LINES.cap }],
      rounding: { mode: "down", stage: "total", step: 0.5 },
    });

    expect(kept?.totalSuppressed).toBeUndefined();
  });

  it.each([["a criterion", "criteria.1"]])(
    "works out no total when %s fails its check",
    (_rule, key) => {
      const grading = sheet({
        combination: { ...rule(LINES.average), method: "mean", step: 0.5 },
        conventions: [rule(LINES.convention)],
        limits: [{ ...rule(LINES.cap), criteria: ["argument"], max: 1 }],
        rounding: { ...rule(LINES.rounding), mode: "down", stage: "total", step: 0.5 },
      });

      expect(keep({ grading })?.totalSuppressed).toBeUndefined();
      expect(keep({ grading, unsupported: [key] })?.totalSuppressed).toBe(true);
    },
  );

  it("drops a scale with an unconfirmed level and keeps the criterion's maximum", () => {
    const kept = keep({ grading: sheet(), unsupported: ["criteria.0.awards.0"] });

    expect(kept?.criteria[0]).toMatchObject({ id: "argument", points: 4 });
    expect(kept?.criteria[0]?.awards).toBeUndefined();
  });

  it("works out no total when the criteria combine in a way it can't compute", () => {
    const kept = keep({
      grading: sheet({ combination: { ...rule(LINES.average), method: "other", step: null } }),
    });

    expect(kept?.combination).toBeNull();
    expect(kept?.totalSuppressed).toBe(true);
  });

  it("works out no total when the documents take marks off in a way the sheet can't hold", () => {
    const kept = keep({ grading: sheet({ deductions: [rule(LINES.convention)] }) });

    expect(kept?.totalSuppressed).toBe(true);
  });

  it("asks nothing about a conduct rule a typed answer can't break", () => {
    const grading = sheet({
      zeroing: [{ ...rule(LINES.zeroConduct), kinds: ["other"], maxLines: null }],
    });

    expect(statements(grading).has("zeroing.0")).toBe(false);
    expect(keep({ grading })).toMatchObject({ zeroing: [] });
    expect(keep({ grading })?.totalSuppressed).toBeUndefined();
  });

  it("checks a sole criterion's points and a long level by the opening words its passage quotes", () => {
    const long = {
      ...award({
        passage: "Full solution: the answer states every law … with its units",
        points: 2,
      }),
      text: FULL_SOLUTION.replace(")1;", ");"),
    };

    const unread = { ...long, text: FULL_SOLUTION.replace("states every law", "states no law") };

    const [criterion] = sheet().criteria;
    assert(criterion);
    const said = statements(sheet({ criteria: [{ ...criterion, awards: [long, unread] }] }));

    expect(said.get("criteria.0")).toContain("the answer is assessed, worth at most 4 points");

    expect(said.get("criteria.0.awards.0")).toContain(
      'an answer at the level that begins "Full solution: the answer states every law" earns 2 points',
    );

    expect(said.get("criteria.0.awards.1")).toContain(`the level "${unread.text}"`);
  });

  it.each([
    ["whose passage quotes it whole", LINES.argumentLong, FULL_SOLUTION],
    [
      "whose opening and ending another row shares",
      "Full solution: the answer states every law … with its units 2",
      DRAWN_SOLUTION,
    ],
    [
      "that changes a number in its row",
      "Expand (x + y)2 fully, … of x and y 2",
      EXPANSION.replace(")2", ")3"),
    ],
  ])("checks a long level %s by its full text", (_case, passage, text) => {
    const level = { ...award({ passage, points: 2 }), text };
    const [criterion] = sheet().criteria;
    assert(criterion);
    const said = statements(sheet({ criteria: [{ ...criterion, awards: [level] }] }));

    expect(said.get("criteria.0.awards.0")).toContain(`the level "${text}"`);
  });

  it("names a long level that repeats its closing words by its opening words", () => {
    const level = {
      ...award({
        passage:
          "The answer states all relevant laws and correctly defines every symbol … the correct answer",
        points: 2,
      }),
      text: REPEATED_ENDING,
    };

    const [criterion] = sheet().criteria;
    assert(criterion);
    const said = statements(sheet({ criteria: [{ ...criterion, awards: [level] }] }));

    expect(said.get("criteria.0.awards.0")).toContain(
      'the level that begins "The answer states all relevant laws and correctly defines every symbol"',
    );
  });

  it("names a long level by its opening words when its passage opens with its criterion's name and the reading numbers its list", () => {
    const level = {
      ...award({
        passage:
          "Criterion 2 … Full answer, which includes: … IV) the right answer is given with its units … 2",
        points: 2,
      }),
      text: LISTED_SOLUTION.replace("includes: the", "includes: I) the")
        .replace("; every", "; II) every")
        .replace("; the transformations", "; III) the transformations")
        .replace("; the right", "; IV) the right"),
    };

    const [criterion] = sheet().criteria;
    assert(criterion);
    const said = statements(sheet({ criteria: [{ ...criterion, awards: [level] }] }));

    expect(said.get("criteria.0.awards.0")).toContain(
      'an answer at the level that begins "Full answer, which includes:" earns 2 points',
    );
  });

  it.each([
    ["the points right after it", "Full answer, which includes: … 2", true],
    ["points its row doesn't give", "Full answer, which includes: … 3", false],
  ])(
    "names a long level by its opening words only when its passage skips to %s",
    (_case, passage, byOpening) => {
      const level = { ...award({ passage, points: 2 }), text: LISTED_SOLUTION };
      const [criterion] = sheet().criteria;
      assert(criterion);
      const said = statements(sheet({ criteria: [{ ...criterion, awards: [level] }] }));

      expect(said.get("criteria.0.awards.0")).toContain(
        byOpening
          ? 'the level that begins "Full answer, which includes:"'
          : `the level "${LISTED_SOLUTION}"`,
      );
    },
  );

  it("checks a level by its full text when its passage's heading sits above another row that opens the same way", () => {
    const level = {
      ...award({
        passage: "Criterion 3 … Full solution: the answer states every law … with its units 2",
        points: 2,
      }),
      text: VOLTAGE_SOLUTION,
    };

    const [criterion] = sheet().criteria;
    assert(criterion);
    const said = statements(sheet({ criteria: [{ ...criterion, awards: [level] }] }));

    expect(said.get("criteria.0.awards.0")).toContain(`the level "${VOLTAGE_SOLUTION}"`);
  });

  it("names a long convention its passage skips part of by its opening words", () => {
    const convention = {
      ...rule("Full solution: the answer states every law … with its units"),
      text: FULL_SOLUTION,
    };

    const said = statements(sheet({ conventions: [convention] }));

    expect(said.get("conventions.0")).toContain(
      'the grading rule that begins "Full solution: the answer states every law" applies',
    );
  });

  it("names a criterion its passage only numbers by its place", () => {
    const [argument, language] = sheet().criteria;
    assert(argument && language);
    const numbered = { ...argument, passage: "Argument (0–4 marks)", text: "Building the case" };
    const said = statements(sheet({ criteria: [numbered, language] }));

    expect(said.get("criteria.0")).toContain(
      "criterion 1 of 2 is assessed, worth at most 4 points",
    );

    expect(said.get("criteria.1")).toContain(`"${LINES.language}" is assessed`);
  });
});
