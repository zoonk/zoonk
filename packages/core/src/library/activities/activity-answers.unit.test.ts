import { describe, expect, it } from "vitest";
import { type ActivityAnswer } from "./activity-answer-schema";
import { checkActivityAnswer, getActivityRoundedAnswer } from "./activity-answers";
import { activityContentSchema } from "./activity-templates";

const interaction = { explanation: "Here is why.", kind: "interaction" };

function content(template: string, fields: object, check: object = interaction) {
  return activityContentSchema.parse({
    check,
    data: { isExample: true },
    fields,
    prompt: "Try it.",
    template,
  });
}

function grade(activity: ReturnType<typeof content>, answer: ActivityAnswer): boolean {
  return checkActivityAnswer(activity, answer);
}

function value(typed: number): ActivityAnswer {
  return { kind: "numeric", value: typed };
}

describe(checkActivityAnswer, () => {
  it("grades choice and numeric checks from the check itself", () => {
    const numberLine = content(
      "numberLine",
      { label: "Temperature", max: 7, min: -5, moves: [{ by: 8 }], start: -3, step: 1 },
      {
        answer: 5,
        explanation: "Why.",
        kind: "numeric",
        question: "Where?",
        tolerance: { kind: "absolute", value: 0.5 },
      },
    );

    const listening = content(
      "keyboardFretboard",
      { byEar: true, instruments: ["piano"], target: { kind: "notes", notes: ["C", "G"] } },
      {
        kind: "choice",
        options: [
          { id: "a", isCorrect: true, reason: "Yes.", text: "A perfect fifth" },
          { id: "b", isCorrect: false, reason: "No.", text: "A major third" },
        ],
        question: "What did you hear?",
      },
    );

    expect(grade(numberLine, { kind: "numeric", value: 5.4 })).toBe(true);
    expect(grade(numberLine, { kind: "numeric", value: 6 })).toBe(false);
    expect(grade(numberLine, { kind: "choice", optionId: "a" })).toBe(false);
    expect(grade(listening, { kind: "choice", optionId: "a" })).toBe(true);
    expect(grade(listening, { kind: "choice", optionId: "b" })).toBe(false);
  });

  it("takes a number rounded to the places the learner typed, when it keeps two significant digits", () => {
    const line = { label: "Rise", max: 20, min: 0, moves: [{ by: 2 }], start: 10, step: 1 };

    const check = (answer: number, tolerance: number) =>
      content("numberLine", line, {
        answer,
        explanation: "Why.",
        kind: "numeric",
        question: "By what percent did the price rise?",
        tolerance: { kind: "absolute", value: tolerance },
      });

    const rise = check(11.88, 0.1);
    const share = check(0.38, 0.001);

    expect([12, 11.9, 11.88].map((typed) => grade(rise, value(typed)))).toStrictEqual([
      true,
      true,
      true,
    ]);

    expect([11, 13, 10].map((typed) => grade(rise, value(typed)))).toStrictEqual([
      false,
      false,
      false,
    ]);

    expect([0.38, 0.4, 0].map((typed) => grade(share, value(typed)))).toStrictEqual([
      true,
      false,
      false,
    ]);
  });

  it("counts a guess on the scale within a tenth of the real value, or the check's wider tolerance", () => {
    const fields = {
      max: 1_000_000_000,
      min: 1,
      scale: "log",
      takeaway: "Dividing powers of ten subtracts them.",
      truth: {
        expression: "7 * 10^(-5) / (1 * 10^(-10))",
        kind: "computed",
        workings: [{ expression: "7 * 10^(-5) / (1 * 10^(-10))", label: "Atoms across" }],
      },
      unit: "atoms",
    };

    const check = {
      answer: 700_000,
      explanation: "Why.",
      kind: "numeric",
      question: "How many atoms fit across the hair?",
    };

    const strict = content("guessReveal", fields, {
      ...check,
      tolerance: { kind: "relative", value: 0.01 },
    });

    const loose = content("guessReveal", fields, {
      ...check,
      tolerance: { kind: "relative", value: 0.25 },
    });

    expect(grade(strict, { kind: "numeric", value: 710_000 })).toBe(true);
    expect(grade(strict, { kind: "numeric", value: 660_000 })).toBe(true);
    expect(grade(strict, { kind: "numeric", value: 790_000 })).toBe(false);
    expect(grade(loose, { kind: "numeric", value: 790_000 })).toBe(true);
  });

  it("counts a guess exactly a tenth away, which floating point puts a hair past it", () => {
    const guess = content(
      "guessReveal",
      {
        max: 2,
        min: 0,
        scale: "linear",
        takeaway: "A liter is a thousand milliliters.",
        truth: { kind: "cited", value: 1 },
        unit: "liters",
      },
      {
        answer: 1,
        explanation: "Why.",
        kind: "numeric",
        question: "How many liters fill the bottle?",
        tolerance: { kind: "relative", value: 0.01 },
      },
    );

    expect(grade(guess, { kind: "numeric", value: 1.1 })).toBe(true);
    expect(grade(guess, { kind: "numeric", value: 0.9 })).toBe(true);
    expect(grade(guess, { kind: "numeric", value: 1.1001 })).toBe(false);
  });

  it("keeps a small-unit guess's tolerance relative to a tiny answer", () => {
    const guess = content(
      "guessReveal",
      {
        max: 2 * 1e-8,
        min: 0,
        scale: "linear",
        takeaway: "Lengths can be measured in meters.",
        truth: { kind: "cited", value: 1e-8 },
        unit: "m",
      },
      {
        answer: 1e-8,
        explanation: "Why.",
        kind: "numeric",
        question: "How long is it?",
        tolerance: { kind: "relative", value: 0.1 },
      },
    );

    expect(grade(guess, { kind: "numeric", value: 1e-8 * 1.1 })).toBe(true);
    expect(grade(guess, { kind: "numeric", value: 1e-8 * 0.9 })).toBe(true);
    expect(grade(guess, { kind: "numeric", value: 1e-8 * 1.2 })).toBe(false);
    expect(grade(guess, { kind: "numeric", value: 1e-8 * 0.8 })).toBe(false);
  });

  it("accepts floating-point noise around zero with zero absolute tolerance", () => {
    const formula = content("patternTester", {
      examples: [
        { inputs: [{ name: "noise", value: 1e-17 }], output: 0 },
        { inputs: [{ name: "noise", value: -1e-17 }], output: 0 },
      ],
      hints: [],
      mode: "formula",
      solution: "0",
      task: "Return zero.",
      tolerance: { kind: "absolute", value: 0 },
    });

    expect(grade(formula, { kind: "pattern", pattern: "noise" })).toBe(true);
    expect(grade(formula, { kind: "pattern", pattern: "0.001" })).toBe(false);
  });

  it("keeps formula examples' relative tolerance small", () => {
    const formula = content("patternTester", {
      examples: [
        { inputs: [{ name: "length", value: 1e-8 }], output: 1e-8 },
        { inputs: [{ name: "length", value: 5e-9 }], output: 5e-9 },
      ],
      hints: [],
      mode: "formula",
      solution: "length",
      task: "Return the length in meters.",
      tolerance: { kind: "relative", value: 0.1 },
    });

    expect(grade(formula, { kind: "pattern", pattern: "length * 1.1" })).toBe(true);
    expect(grade(formula, { kind: "pattern", pattern: "length * 1.2" })).toBe(false);
  });

  it("checks each guessed year even when the order is right", () => {
    const timeline = content("timeline", {
      anchors: [{ label: "Great Pyramid", year: -2560 }],
      end: 2000,
      events: [
        { id: "moon", label: "Moon landing", year: 1969 },
        { id: "cleo", label: "Cleopatra", year: -51 },
      ],
      start: -3000,
    });

    const placed = (moon: number, cleo: number) =>
      grade(timeline, {
        kind: "timeline",
        placements: [
          { id: "moon", year: moon },
          { id: "cleo", year: cleo },
        ],
      });

    expect(placed(-2000, -3000)).toBe(false);
    expect(placed(1969, -51)).toBe(true);
    expect(placed(2000, -50)).toBe(true);
    expect(placed(1919, -101)).toBe(true);
    expect(placed(1918, -51)).toBe(false);
    expect(placed(2001, -51)).toBe(false);
    expect(placed(1969, 0)).toBe(false);
    expect(grade(timeline, { ids: ["cleo", "moon"], kind: "order" })).toBe(false);

    expect(
      grade(timeline, {
        kind: "timeline",
        placements: [
          { id: "moon", year: 1969 },
          { id: "moon", year: 1969 },
        ],
      }),
    ).toBe(false);
  });

  it("keeps close dates distinct across the era and on the right side of an anchor", () => {
    const timeline = content("timeline", {
      anchors: [{ label: "Treaty", year: 3 }],
      end: 2000,
      events: [
        { id: "a", label: "First", year: -1 },
        { id: "b", label: "Second", year: 1 },
      ],
      start: -3000,
    });

    const placed = (a: number, b: number) =>
      grade(timeline, {
        kind: "timeline",
        placements: [
          { id: "b", year: b },
          { id: "a", year: a },
        ],
      });

    expect(placed(-1, 1)).toBe(true);
    expect(placed(-1, 2)).toBe(true);
    expect(placed(-1, 3)).toBe(false);
    expect(placed(-1, 4)).toBe(false);
    expect(placed(1, 1)).toBe(false);
    expect(placed(1, -1)).toBe(false);
  });

  it("grades assignments and selections as data", () => {
    const categorize = content("categorize", {
      groups: [
        { id: "chemical", label: "New substance", rule: "Something new forms." },
        { id: "physical", label: "Same substance", rule: "Only the form changes." },
      ],
      items: [
        { groupId: "chemical", id: "burn", text: "Burning wood", why: "Ash forms." },
        { groupId: "physical", id: "melt", text: "Melting ice", why: "Still water." },
        { groupId: "chemical", id: "rust", text: "Rusting iron", why: "Oxide forms." },
      ],
    });

    expect(
      grade(categorize, {
        kind: "assignment",
        pairs: { burn: "chemical", melt: "physical", rust: "chemical" },
      }),
    ).toBe(true);

    expect(
      grade(categorize, {
        kind: "assignment",
        pairs: { burn: "chemical", melt: "chemical", rust: "chemical" },
      }),
    ).toBe(false);

    expect(
      grade(categorize, { kind: "assignment", pairs: { burn: "chemical", melt: "physical" } }),
    ).toBe(false);
  });

  it("accepts any complete molecule with the formula's atoms and rejects missing bonds", () => {
    const molecule = content("moleculeBuilder", { elements: ["C", "O"], formula: "CO2" });

    const atoms = [
      { element: "O", id: "o1" },
      { element: "C", id: "c" },
      { element: "O", id: "o2" },
    ];

    expect(
      grade(molecule, {
        atoms,
        bonds: [
          { from: "o1", order: 2, to: "c" },
          { from: "c", order: 2, to: "o2" },
        ],
        kind: "molecule",
      }),
    ).toBe(true);

    expect(
      grade(molecule, {
        atoms,
        bonds: [
          { from: "o1", order: 2, to: "c" },
          { from: "c", order: 1, to: "o2" },
        ],
        kind: "molecule",
      }),
    ).toBe(false);
  });

  it("fills a Punnett grid from the alleles, whatever order the learner writes them in", () => {
    const punnett = content("combinationGrid", {
      columns: { label: "White", values: ["p", "p"] },
      rows: { label: "Purple", values: ["P", "p"] },
      rule: "alleles",
      title: "Flower color",
      traits: { dominant: "Purple", recessive: "White" },
    });

    expect(grade(punnett, { cells: ["Pp", "pP", "pp", "pp"], kind: "grid" })).toBe(true);
    expect(grade(punnett, { cells: ["Pp", "Pp", "Pp", "pp"], kind: "grid" })).toBe(false);
  });

  it("fills a number grid by its rule, reading each number as written", () => {
    const sums = content("combinationGrid", {
      columns: { label: "Second", values: [1, 11] },
      rows: { label: "First", values: [1, 10] },
      rule: "sum",
      title: "Sums",
    });

    expect(grade(sums, { cells: ["2", "12", "11", "21"], kind: "grid" })).toBe(true);
    expect(grade(sums, { cells: ["2", "21", "11", "12"], kind: "grid" })).toBe(false);
  });

  it("runs the learner's pattern against the examples", () => {
    const zip = content("patternTester", {
      hints: [],
      mode: "regex",
      shouldMatch: ["94103", "94103-1234"],
      shouldNotMatch: ["9410", "941031"],
      solution: String.raw`^\d{5}(-\d{4})?$`,
      task: "Match US ZIP codes.",
    });

    const tip = content("patternTester", {
      examples: [
        { inputs: [{ name: "A1", value: 40 }], output: 6 },
        { inputs: [{ name: "A1", value: 100 }], output: 15 },
      ],
      hints: [],
      mode: "formula",
      solution: "A1*0.15",
      task: "A 15% tip.",
      tolerance: { kind: "absolute", value: 0.001 },
    });

    expect(grade(zip, { kind: "pattern", pattern: String.raw`^[0-9]{5}(-[0-9]{4})?$` })).toBe(true);
    expect(grade(zip, { kind: "pattern", pattern: String.raw`\d{5}` })).toBe(false);
    expect(grade(zip, { kind: "pattern", pattern: "(" })).toBe(false);
    expect(grade(tip, { kind: "pattern", pattern: "=A1 * 15 / 100" })).toBe(true);
    expect(grade(tip, { kind: "pattern", pattern: "=A1 * 0.2" })).toBe(false);
  });

  it("compares program output and query results", () => {
    const runner = content("codeRunner", {
      editableLines: [1],
      expectedOutput: "5050\n",
      language: "python",
      mistakes: [],
      solution: "print(sum(range(1, 101)))",
      starterCode: "print(sum(range(1, 101)))",
    });

    const query = content("sqlPlayground", {
      expected: { columns: ["name"], orderMatters: false, rows: [["India"], ["China"]] },
      mistakes: [],
      solution: "SELECT name FROM countries;",
      tables: [
        {
          columns: [{ name: "name", type: "text" }],
          name: "countries",
          rows: [["India"], ["China"]],
        },
      ],
    });

    expect(grade(runner, { kind: "output", output: "5050  \n\n" })).toBe(true);
    expect(grade(runner, { kind: "output", output: "4950" })).toBe(false);

    expect(grade(query, { columns: ["NAME"], kind: "rows", rows: [["China"], ["India"]] })).toBe(
      true,
    );

    expect(grade(query, { columns: ["name"], kind: "rows", rows: [["China"]] })).toBe(false);
  });

  it("accepts a query's columns in any order, each with its own values", () => {
    const deliveries = content("sqlPlayground", {
      expected: {
        columns: ["item", "quantity"],
        orderMatters: true,
        rows: [
          ["Notebook", 8],
          ["Folder", 15],
        ],
      },
      mistakes: [],
      solution: "SELECT item, quantity FROM deliveries;",
      tables: [
        {
          columns: [
            { name: "item", type: "text" },
            { name: "quantity", type: "integer" },
          ],
          name: "deliveries",
          rows: [
            ["Notebook", 8],
            ["Folder", 15],
          ],
        },
      ],
    });

    const swapped = [
      [8, "Notebook"],
      [15, "Folder"],
    ];

    expect(grade(deliveries, { columns: ["Quantity", "item"], kind: "rows", rows: swapped })).toBe(
      true,
    );

    expect(
      grade(deliveries, { columns: ["item", "quantity"], kind: "rows", rows: swapped }),
      "headings over the wrong values",
    ).toBe(false);

    expect(
      grade(deliveries, { columns: ["price", "item"], kind: "rows", rows: swapped }),
      "another column's heading",
    ).toBe(false);

    expect(
      grade(deliveries, {
        columns: ["quantity", "item"],
        kind: "rows",
        rows: swapped.toReversed(),
      }),
      "rows out of the order asked",
    ).toBe(false);
  });

  it("keeps columns that share a name in the order the query gives them", () => {
    const staff = content("sqlPlayground", {
      expected: { columns: ["name", "name"], orderMatters: false, rows: [["Ana", "Rui"]] },
      mistakes: [],
      solution:
        "SELECT staff.name, boss.name FROM staff JOIN staff AS boss ON boss.id = staff.boss;",
      tables: [
        {
          columns: [
            { name: "id", type: "integer" },
            { name: "name", type: "text" },
            { name: "boss", type: "integer" },
          ],
          name: "staff",
          rows: [
            [1, "Rui", null],
            [2, "Ana", 1],
          ],
        },
      ],
    });

    const columns = ["name", "name"];

    expect(grade(staff, { columns, kind: "rows", rows: [["Ana", "Rui"]] })).toBe(true);
    expect(grade(staff, { columns, kind: "rows", rows: [["Rui", "Ana"]] })).toBe(false);
  });

  it("grades music by pitch class and rhythm by timing", () => {
    const chord = content("keyboardFretboard", {
      instruments: ["piano"],
      target: { kind: "chord", quality: "minor", root: "C" },
    });

    const clave = content("rhythmTapper", {
      pattern: "x..x",
      rounds: 1,
      stepsPerBeat: 4,
      tempo: 60,
      toleranceMs: 50,
    });

    expect(grade(chord, { kind: "notes", notes: ["C4", "Eb4", "G4"] })).toBe(true);
    expect(grade(chord, { kind: "notes", notes: ["C3", "D#5", "G2"] })).toBe(true);
    expect(grade(chord, { kind: "notes", notes: ["C4", "E4", "G4"] })).toBe(false);
    expect(grade(clave, { kind: "rhythm", tapTimesMs: [120, 880] })).toBe(true);
    expect(grade(clave, { kind: "rhythm", tapTimesMs: [120, 1020] })).toBe(false);
    expect(grade(clave, { kind: "rhythm", tapTimesMs: [120] })).toBe(false);
    expect(grade(clave, { kind: "rhythm", tapTimesMs: [500, 1250] })).toBe(false);
  });

  it("grades line shifts and cause and effect links", () => {
    const market = content("lineCrossing", {
      change: "Bird flu.",
      feedback: { wrongDirection: "Less supply.", wrongLine: "Not demand." },
      lines: [
        { id: "supply", intercept: 1, label: "Supply", slope: 0.5 },
        { id: "demand", intercept: 10, label: "Demand", slope: -1 },
      ],
      shift: { amount: 2, direction: "left", line: "supply" },
      xLabel: "Eggs",
      yLabel: "Price",
    });

    const chain = content("causeEffectChain", {
      links: [
        { from: "plow", to: "dust", why: "Bare soil." },
        { from: "drought", to: "dust", why: "Dry soil." },
      ],
      nodes: [
        { id: "plow", label: "Plowing" },
        { id: "drought", label: "Drought" },
        { id: "dust", label: "Dust storms" },
      ],
    });

    expect(grade(market, { curve: "supply", direction: "left", kind: "curveShift" })).toBe(true);
    expect(grade(market, { curve: "demand", direction: "left", kind: "curveShift" })).toBe(false);

    expect(
      grade(chain, {
        kind: "links",
        links: [
          { from: "drought", to: "dust" },
          { from: "plow", to: "dust" },
        ],
      }),
    ).toBe(true);

    expect(
      grade(chain, {
        kind: "links",
        links: [
          { from: "dust", to: "plow" },
          { from: "drought", to: "dust" },
        ],
      }),
    ).toBe(false);
  });
});

function scaleGuess(answer: number) {
  return content(
    "guessReveal",
    {
      max: 3650,
      min: 1,
      scale: "log",
      takeaway: "A billion seconds is about 32 years.",
      truth: { kind: "cited", value: answer },
      unit: "days",
    },
    {
      answer,
      explanation: "Why.",
      kind: "numeric",
      question: "How many days is a million seconds?",
      tolerance: { kind: "relative", value: 0.01 },
    },
  );
}

describe(getActivityRoundedAnswer, () => {
  it.each([
    { answer: 0.1667, places: 1, tolerance: 0.05 },
    { answer: 0.1667, places: 2, tolerance: 0.000001 },
    { answer: 0.1003, places: 4, tolerance: 0.000001 },
    { answer: 12, places: null, tolerance: 0.1 },
  ])(
    "recommends $places places for $answer with tolerance $tolerance",
    ({ answer, tolerance, places }) => {
      const activity = content(
        "unitCircle",
        { angleUnit: "degrees", frame: "A wheel.", show: ["sin", "cos"], startAngle: 0 },
        {
          answer,
          explanation: "Why.",
          kind: "numeric",
          question: "What is the value?",
          tolerance: { kind: "absolute", value: tolerance },
        },
      );

      expect(getActivityRoundedAnswer(activity)?.places).toBe(places);
    },
  );

  it("writes a guess on a scale as its picture writes the real value, not as the guess may land", () => {
    expect(checkActivityAnswer(scaleGuess(11.57), { kind: "numeric", value: 12 })).toBe(true);
    expect(getActivityRoundedAnswer(scaleGuess(11.57))).toStrictEqual({ places: 1, value: 11.6 });
    expect(getActivityRoundedAnswer(scaleGuess(2.5))).toStrictEqual({ places: 1, value: 2.5 });
    expect(getActivityRoundedAnswer(scaleGuess(1234.5))).toStrictEqual({ places: 0, value: 1235 });
    expect(getActivityRoundedAnswer(scaleGuess(32))).toStrictEqual({ places: null, value: 32 });
  });
});
