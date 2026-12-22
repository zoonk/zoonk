import {
  activityContentFixtures,
  engineModeFixtures,
  sandboxCodeRunnerFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import {
  choiceCheck,
  exampleData,
  numericCheck,
} from "@zoonk/testing/fixtures/activity-contents/activity-checks";
import { describe, expect, it } from "vitest";
import { parseStepContent } from "../steps/contract/step-contract";
import { checkActivityAnswer } from "./activity-answers";
import { type ActivityTemplateId, activityTemplates } from "./activity-templates";
import { writtenExploreActivitySchema } from "./explore-activity-schema";
import { DEFAULT_PROCESS_ICON } from "./process-icons";
import { validateActivity, validateExploreActivity } from "./validate-activity";

const fixtures = activityContentFixtures satisfies Record<ActivityTemplateId, unknown>;

/** Shared fixtures keep the cited sources stored activities have; a writer marks made-up data instead. */
function asWritten<CONTENT extends object>(content: CONTENT): CONTENT {
  return "data" in content &&
    content.data &&
    typeof content.data === "object" &&
    "source" in content.data
    ? { ...content, data: exampleData }
    : content;
}

function issueCodes(content: unknown): string[] {
  const result = validateActivity(content);
  return result.ok ? [] : result.issues.map((item) => item.code);
}

function processOf(count: number) {
  const longProcess = structuredClone(fixtures.processOrder);

  longProcess.fields.steps = Array.from({ length: count }, (_, index) => ({
    icon: DEFAULT_PROCESS_ICON,
    id: `step-${index}`,
    text: `Step ${index + 1}`,
    why: `It needs step ${index}.`,
  }));

  return longProcess;
}

const draw = (width: string) =>
  validateExploreActivity({
    fields: {
      outputs: [{ formula: "x*3+1", id: "y", label: "Result" }],
      shapes: {
        alt: "A bar for the result",
        items: [{ height: "20", kind: "rectangle", width, x: "10", y: "50" }],
      },
      variables: [{ initial: 0, label: "Input", max: 2, min: 0, name: "x", step: 1 }],
    },
    template: "formulaModel",
  });

describe(validateActivity, () => {
  it("requires a drawing that moves and stays in the frame even at intermediate slider stops", () => {
    expect(draw("20*(x*3+1)")).toMatchObject({ ok: true });
    expect(draw("20")).toMatchObject({ issues: [{ code: "missingInteraction" }], ok: false });
    expect(draw("20+300*x*(2-x)")).toMatchObject({ issues: [{ code: "formulaFails" }], ok: false });
  });

  it("requires names for every position and every state the drawing can reach", () => {
    const names = [
      { label: "Open", value: 2 },
      { label: "Closed", value: 0 },
    ];

    const both = [...names, { label: "Half", value: 1 }];

    const model = (choices: typeof names, states: typeof names) =>
      validateExploreActivity({
        fields: {
          outputs: [{ formula: "x", id: "gate", label: "Gate", states }],
          shapes: {
            alt: "A sliding gate",
            items: [{ kind: "line", x: "10", x2: "20+x*30", y: "20", y2: "20" }],
          },
          variables: [{ choices, initial: 0, label: "Lever", max: 2, min: 0, name: "x", step: 1 }],
        },
        template: "formulaModel",
      });

    expect(model(both, both).ok).toBe(true);
    expect(model(names, both).ok).toBe(false);
    expect(model(both, names).ok).toBe(false);
    expect(model([...names, { label: "Half", value: 2 }], both).ok).toBe(false);
  });

  it("requires a visible measuring guide and a goal that needs a control move", () => {
    const check = numericCheck(2, {
      inputs: [
        { name: "length", value: 2 },
        { name: "guide", value: 1 },
      ],
    });

    const measure = (opacity: string) => ({
      check,
      fields: {
        events: [{ label: "Show guide", name: "guide" }],
        outputs: [{ formula: "length", id: "reading", label: "Length" }],
        shapes: {
          alt: "A line beside a guide",
          items: [
            { kind: "line", x: "10", x2: "10+30*length", y: "30", y2: "30" },
            {
              kind: "line",
              opacity,
              when: { name: "guide", values: [1] },
              x: "10",
              x2: "40",
              y: "40",
              y2: "40",
            },
          ],
        },
        variables: [{ initial: 1, label: "Length", max: 3, min: 1, name: "length", step: 1 }],
      },
      practice: fixtures.sheet.practice,
      prompt: "Measure the line.",
      template: "formulaModel",
    });

    const model = measure("1");

    expect(issueCodes(model)).toStrictEqual([]);

    const typed = {
      ...model,
      fields: {
        ...model.fields,
        shapes: {
          ...model.fields.shapes,
          items: [{ kind: "line", x: "10", x2: "20+guide*20", y: "30", y2: "30" }],
        },
        variables: model.fields.variables.map((variable) => ({ ...variable, control: "answer" })),
      },
    };

    expect(issueCodes(typed)).toStrictEqual([]);

    const wide = {
      ...typed,
      fields: {
        ...typed.fields,
        shapes: {
          ...typed.fields.shapes,
          items: [{ kind: "line", x: "10", x2: "20+guide*20", y: "position", y2: "position" }],
        },
        variables: [
          { ...typed.fields.variables[0], max: 10_000 },
          { initial: 1, label: "Position", max: 10, min: 1, name: "position", step: 1 },
        ],
      },
    };

    expect(issueCodes(wide)).toStrictEqual([]);

    expect(
      issueCodes({
        ...wide,
        check: { ...check, answer: 1, inputs: [{ name: "length", value: 1 }] },
      }),
    ).toContain("answerMismatch");

    const gated = {
      ...typed,
      fields: {
        ...typed.fields,
        outputs: [{ formula: "length * guide", id: "reading", label: "Length" }],
      },
    };

    expect(
      checkActivityAnswer(parseStepContent("activity", gated), {
        inputs: [
          { name: "length", value: 2 },
          { name: "guide", value: 0 },
        ],
        kind: "inputs",
      }),
    ).toBe(true);

    expect(issueCodes(gated)).toContain("answerMismatch");

    expect(
      issueCodes({ ...typed, check: { ...check, inputs: [{ name: "guide", value: 1 }] } }),
    ).toContain("answerMismatch");

    expect(
      issueCodes({ ...typed, check: { ...check, inputs: [{ name: "length", value: 2.5 }] } }),
    ).toContain("answerMismatch");

    expect(
      issueCodes({ ...typed, fields: { ...typed.fields, shapes: model.fields.shapes } }),
    ).toContain("formulaFails");

    expect(issueCodes(measure("0"))).toStrictEqual(["missingInteraction"]);

    expect(
      issueCodes({ ...model, check: { ...check, tolerance: { kind: "absolute", value: 1 } } }),
    ).toContain("answerMismatch");

    expect(
      issueCodes({
        ...model,
        check: choiceCheck("Which length?", [
          ["Two", true],
          ["Three", false],
        ]),
      }),
    ).toContain("checkNotAllowed");
  });

  it.each(activityTemplates.map((template) => template.id))("accepts the %s fixture", (id) => {
    const result = validateActivity(asWritten(fixtures[id]));

    expect(result.ok ? [] : result.issues).toStrictEqual([]);
  });

  it.each(
    Object.entries(engineModeFixtures).flatMap(([template, modes]) =>
      Object.entries(modes).map(([mode, content]) => [`${template} (${mode})`, content] as const),
    ),
  )("accepts the %s mode fixture", (_name, content) => {
    const result = validateActivity(asWritten(content));

    expect(result.ok ? [] : result.issues).toStrictEqual([]);
  });

  it.each(sandboxCodeRunnerFixtures.map((content) => [content.fields.language, content] as const))(
    "accepts the %s runner fixture",
    (_id, content) => {
      const result = validateActivity(content);

      expect(result.ok ? [] : result.issues).toStrictEqual([]);
    },
  );

  it("rejects an unknown template and a missing check", () => {
    expect(issueCodes({ ...fixtures.numberLine, template: "confetti" })).toContain(
      "unknownTemplate",
    );

    expect(issueCodes({ ...fixtures.numberLine, check: undefined })).toContain("missingCheck");
    expect(issueCodes("not an activity")).toContain("invalidSchema");
  });

  it("rejects decorative activities with nothing to move", () => {
    const flatSlider = structuredClone(fixtures.formulaModel);
    flatSlider.fields.variables = [{ ...flatSlider.fields.variables[0]!, max: 0, min: 0 }];

    const noJumps = structuredClone(fixtures.numberLine);
    noJumps.fields.moves = [{ by: 0 }];

    const nothingToFind = structuredClone(fixtures.sourceComparison);

    nothingToFind.fields.sources = nothingToFind.fields.sources.map((source) => ({
      ...source,
      passages: source.passages.map((passage) => ({ ...passage, isTarget: false })),
    }));

    expect(issueCodes(flatSlider)).toContain("missingInteraction");
    expect(issueCodes(noJumps)).toContain("missingInteraction");
    expect(issueCodes(nothingToFind)).toContain("missingInteraction");
  });

  it("rejects a code runner solution the learner can't reach by fixing their lines", () => {
    const otherLine = structuredClone(fixtures.codeRunner);
    otherLine.fields.solution = otherLine.fields.solution.replace("total = 0", "total = 1");

    const nothingToFix = structuredClone(fixtures.codeRunner);
    nothingToFix.fields.solution = nothingToFix.fields.starterCode;

    expect(validateActivity(otherLine)).toStrictEqual({
      issues: [
        {
          code: "inconsistentFields",
          message: "The solution must be the starter code with only the editable lines changed",
          path: "fields.solution",
        },
      ],
      ok: false,
    });

    expect(issueCodes(nothingToFix)).toStrictEqual(["missingInteraction"]);
  });

  it("rejects a check kind the template can't tie to its interaction", () => {
    expect(issueCodes({ ...fixtures.timeline, check: fixtures.numberLine.check })).toContain(
      "checkNotAllowed",
    );

    expect(issueCodes({ ...fixtures.codeRunner, check: fixtures.notationPlayer.check })).toContain(
      "checkNotAllowed",
    );
  });

  it("marks bare solver calculations once and keeps ordinary prices and percentages readable", () => {
    const stored = structuredClone(fixtures.stepSolver);
    stored.fields.steps[0]!.math = "R$ 60{,}00 - 25% = R$ 45{,}00";
    const parsed = parseStepContent("activity", stored);

    expect(parsed.fields).toMatchObject({
      steps: [
        { math: String.raw`$$ R\$ 60{,}00 - 25\% = R\$ 45{,}00 $$` },
        { math: "8% of $45 = $3.60" },
      ],
    });

    expect(parseStepContent("activity", parsed)).toStrictEqual(parsed);
  });

  it("rejects answers written by the model that code computes differently", () => {
    expect(
      issueCodes({
        ...fixtures.formulaModel,
        check: { ...fixtures.formulaModel.check, answer: 4000 },
      }),
    ).toContain("answerMismatch");

    expect(issueCodes({ ...fixtures.balance, check: numericCheck(4) })).toContain("answerMismatch");

    const wrongStep = structuredClone(fixtures.stepSolver);
    wrongStep.fields.steps[1] = { ...wrongStep.fields.steps[1]!, value: 4.8 };

    expect(issueCodes(wrongStep)).toContain("answerMismatch");

    const wrongGuess = choiceCheck("How often?", [
      ["About half the time", true, 0.5],
      ["About 1 in 4", false, 0.25],
    ]);

    expect(issueCodes({ ...fixtures.randomSimulation, check: wrongGuess })).toContain(
      "answerMismatch",
    );

    const wrongTrace = structuredClone(fixtures.codeTracer);

    wrongTrace.fields.pauses[0] = {
      ...wrongTrace.fields.pauses[0]!,
      options: [
        { id: "a", text: "5" },
        { id: "b", text: "7" },
      ],
    };

    expect(issueCodes(wrongTrace)).toContain("answerMismatch");

    expect(
      issueCodes({
        ...fixtures.findError,
        fields: { ...fixtures.findError.fields, errorStepId: "s1" },
      }),
    ).toContain("answerMismatch");
  });

  it("requires every guess option to carry its value when the answer is only a number", () => {
    expect(
      issueCodes({
        ...fixtures.randomSimulation,
        check: choiceCheck("How often?", [
          ["Often", true],
          ["Rarely", false],
        ]),
      }),
    ).toContain("answerMismatch");
  });

  it("rejects a numeric check whose inputs sit outside the slider range", () => {
    expect(
      issueCodes({
        ...fixtures.formulaModel,
        check: { ...fixtures.formulaModel.check, inputs: [{ name: "rate", value: 50 }] },
      }),
    ).toContain("answerMismatch");

    expect(
      issueCodes({
        ...fixtures.formulaModel,
        check: { ...fixtures.formulaModel.check, inputs: [{ name: "time", value: 5 }] },
      }),
    ).toContain("answerMismatch");
  });

  it("rejects formulas that fail somewhere in their range", () => {
    const growth = fixtures.formulaModel;

    const divideByRate = {
      ...growth,
      check: choiceCheck("What happens?", [
        ["It grows", true],
        ["It shrinks", false],
      ]),
      fields: {
        ...growth.fields,
        outputs: [{ ...growth.fields.outputs[0]!, formula: "1000 / rate" }],
      },
    };

    const unknownName = structuredClone(growth);
    unknownName.fields.outputs = [{ ...growth.fields.outputs[0]!, formula: "1000 * years" }];

    const projectile = engineModeFixtures.formulaModel.simulation;

    const rootOfNegative = {
      ...projectile,
      fields: {
        ...projectile.fields,
        outputs: [{ formula: "sqrt(angle - 10)", id: "distance", label: "Lands at" }],
      },
    };

    expect(issueCodes(divideByRate)).toContain("formulaFails");
    expect(issueCodes(unknownName)).toContain("formulaFails");
    expect(issueCodes(rootOfNegative)).toContain("formulaFails");
  });

  it("requires a cited source or an example label for activities that show data", () => {
    const { check, fields, prompt, template } = fixtures.chartReader;

    expect(issueCodes({ check, fields, prompt, template })).toContain("missingDataSource");
    expect(validateActivity({ ...fixtures.chartReader, data: exampleData }).ok).toBe(true);
  });

  it("accepts only clock hours on a time-of-day axis and keeps calendar years numeric", () => {
    const chart = { ...fixtures.chartReader, data: exampleData };

    const clock = {
      ...chart.fields,
      points: chart.fields.points.map(({ y }, index) => ({ x: 10 + index, y })),
      spans: chart.fields.spans.map((span, index) => ({
        ...span,
        from: 10 + 2 * index,
        to: 11 + 2 * index,
      })),
      xIsHour: true,
      xLabel: "Time",
    };

    expect(validateActivity(chart).ok).toBe(true);
    expect(validateActivity({ ...chart, fields: clock }).ok).toBe(true);

    expect(issueCodes({ ...chart, fields: { ...chart.fields, xIsHour: true } })).toContain(
      "inconsistentFields",
    );

    expect(
      issueCodes({
        ...chart,
        fields: { ...clock, points: [...clock.points, { x: 13.5, y: 415 }] },
      }),
    ).toContain("inconsistentFields");
  });

  it("refuses a named source unless the data was drawn from a table the template can show", () => {
    const cited = fixtures.chartReader;
    const drawnFrom = { observations: ["a", "b", "c", "d"], sourceHash: "hash", table: "t1" };

    expect(issueCodes(cited)).toStrictEqual(["unboundDataSource"]);
    expect(validateActivity({ ...cited, data: { ...cited.data, drawnFrom } }).ok).toBe(true);

    expect(
      issueCodes({ ...fixtures.distributionExplorer, data: { ...cited.data, drawnFrom } }),
    ).toStrictEqual(["unboundDataSource"]);
  });

  it("keeps a list past its target as written, up to what an answer can send back", () => {
    const kept = validateActivity(processOf(9));
    const unanswerable = validateActivity(processOf(201));

    expect(kept.ok ? [] : kept.issues).toStrictEqual([]);

    expect(unanswerable.ok ? [] : unanswerable.issues).toStrictEqual([
      expect.objectContaining({ code: "inconsistentFields", path: "fields" }),
    ]);
  });

  it("refuses sources with more passages than a learner's marks can send back", () => {
    const manyPassages = structuredClone(fixtures.sourceComparison);
    const [first] = manyPassages.fields.sources;
    const words = Array.from({ length: 201 }, (_, index) => `z${index}q`);

    manyPassages.fields.sources[0] = {
      ...first!,
      excerpt: words.join(" "),
      passages: words.map((text, index) => ({ id: `p-${index}`, isTarget: index === 0, text })),
    };

    const result = validateActivity(manyPassages);

    expect(result.ok ? [] : result.issues).toStrictEqual([
      expect.objectContaining({ code: "inconsistentFields", path: "fields.sources" }),
    ]);
  });

  it("refuses a cause chain or SQL tables whose wrong answers couldn't be sent back", () => {
    const manyNodes = structuredClone(fixtures.causeEffectChain);

    manyNodes.fields.nodes = Array.from({ length: 15 }, (_, index) => ({
      id: `n${index}`,
      label: `Event ${index + 1}`,
      year: 1900 + index,
    }));

    manyNodes.fields.links = manyNodes.fields.nodes
      .slice(1)
      .map((node, index) => ({ from: `n${index}`, to: node.id, why: "One led to the next." }));

    const wideTables = structuredClone(fixtures.sqlPlayground);
    const columns = Array.from({ length: 199 }, (_, index) => `c${index}`);

    wideTables.fields.tables.push({
      columns: columns.map((name) => ({ name, type: "text" as const })),
      name: "wide",
      rows: [columns],
    });

    const chain = validateActivity(manyNodes);
    const sql = validateActivity(wideTables);

    expect(chain.ok ? [] : chain.issues).toContainEqual(
      expect.objectContaining({ code: "inconsistentFields", path: "fields.nodes" }),
    );

    expect(sql.ok ? [] : sql.issues).toContainEqual(
      expect.objectContaining({ code: "inconsistentFields", path: "fields.tables" }),
    );
  });

  it("keeps a list the learner never sends back, however long", () => {
    const manyPlaces = structuredClone(fixtures.mapExplorer);
    const [first] = manyPlaces.fields.places;

    manyPlaces.fields.places = Array.from({ length: 201 }, (_, index) => ({
      ...first!,
      id: `place-${index}`,
      label: `Place ${index + 1}`,
    }));

    const result = validateActivity(asWritten(manyPlaces));

    expect(result.ok ? [] : result.issues).toStrictEqual([]);
  });

  it("rejects inconsistent template data", () => {
    const partsOff = structuredClone(fixtures.areaModel);

    partsOff.fields = {
      height: { parts: [10, 4], total: 14 },
      model: "area",
      unit: "m",
      width: { parts: [20, 4], total: 23 },
    };

    const sameYear = structuredClone(fixtures.timeline);

    sameYear.fields.events = [
      { id: "a", label: "First", year: 1969 },
      { id: "b", label: "Second", year: 1969 },
    ];

    const loop = structuredClone(fixtures.causeEffectChain);
    loop.fields.links = [...loop.fields.links, { from: "dust", to: "plow", why: "Loops back." }];

    const unbuildable = structuredClone(fixtures.moleculeBuilder);
    unbuildable.fields.formula = "CH2";

    const wrongRegex = structuredClone(fixtures.patternTester);
    wrongRegex.fields = { ...fixtures.patternTester.fields, solution: String.raw`^\d{5}` };

    const slowRegex = structuredClone(fixtures.patternTester);
    slowRegex.fields = { ...fixtures.patternTester.fields, solution: String.raw`^(\d+)+$` };

    expect(issueCodes(partsOff)).toContain("inconsistentFields");
    expect(issueCodes(sameYear)).toContain("inconsistentFields");
    expect(issueCodes(loop)).toContain("inconsistentFields");
    expect(issueCodes(unbuildable)).toContain("inconsistentFields");
    expect(issueCodes(wrongRegex)).toContain("answerMismatch");
    expect(issueCodes(slowRegex)).toContain("inconsistentFields");
  });

  it("asks a geometry board only for numbers that stay the same as corners move", () => {
    const board = fixtures.geometryBoard;

    const triangle = [
      { id: "a", movable: false, x: 0, y: 0 },
      { id: "b", movable: false, x: 6, y: 0 },
      { id: "c", movable: true, track: "horizontal", x: 2, y: 4 },
    ];

    const slidingArea = {
      ...board,
      check: numericCheck(12),
      fields: { ...board.fields, measure: "area", points: triangle },
    };

    const freeArea = structuredClone(slidingArea);
    freeArea.fields.points[2] = { id: "c", movable: true, x: 2, y: 4 };

    expect(validateActivity(slidingArea).ok).toBe(true);
    expect(issueCodes(freeArea)).toContain("answerMismatch");

    expect(issueCodes({ ...board, fields: { ...board.fields, measure: "perimeter" } })).toContain(
      "answerMismatch",
    );
  });

  it("keeps a Pythagoras board's right angle as its corners move", () => {
    const board = {
      ...fixtures.geometryBoard,
      check: choiceCheck("What stays true?", [
        ["The two small squares fill the big one", true],
        ["All three squares grow", false],
      ]),
      fields: {
        invariant: "a² + b² = c²",
        measure: "pythagoras",
        points: [
          { id: "a", movable: false, x: 0, y: 0 },
          { id: "b", movable: true, track: "horizontal", x: 4, y: 0 },
          { id: "c", movable: true, track: "vertical", x: 0, y: 3 },
        ],
      },
    };

    const freeCorner = structuredClone(board);
    freeCorner.fields.points[1] = { id: "b", movable: true, x: 4, y: 0 };

    const movingRightAngle = structuredClone(board);
    movingRightAngle.fields.points[0] = { id: "a", movable: true, x: 0, y: 0 };

    expect(validateActivity(board).ok).toBe(true);
    expect(issueCodes(freeCorner)).toContain("inconsistentFields");
    expect(issueCodes(movingRightAngle)).toContain("inconsistentFields");
  });

  it("keeps unit circle angles within one turn", () => {
    const circle = fixtures.unitCircle;

    expect(issueCodes({ ...circle, fields: { ...circle.fields, startAngle: 400 } })).toContain(
      "inconsistentFields",
    );

    expect(
      issueCodes({
        ...circle,
        check: { ...circle.check, inputs: [{ name: "angle", value: 390 }] },
      }),
    ).toContain("answerMismatch");
  });

  it("numbers a labeled picture's parts once each, with names it offers", () => {
    const sameTwice = structuredClone(fixtures.labeledDiagram);
    sameTwice.fields.parts = [...sameTwice.fields.parts, { label: "Septum", part: "Aorta" }];

    const unknownMixUp = structuredClone(fixtures.labeledDiagram);
    unknownMixUp.fields.mixUps = [{ feedback: "Why.", labels: ["Aorta", "Vena cava"] }];

    expect(issueCodes(sameTwice)).toContain("inconsistentFields");
    expect(issueCodes(unknownMixUp)).toContain("inconsistentFields");
  });

  it("keeps a process whose step names an icon the player can't draw, with the default icon", () => {
    const madeUpIcon = structuredClone(fixtures.processOrder);

    madeUpIcon.fields.steps = madeUpIcon.fields.steps.map((step, index) =>
      index === 0 ? { ...step, icon: "sunshine" } : step,
    );

    const activity = validateActivity(madeUpIcon);

    const explore = validateExploreActivity({
      ...explored("processOrder"),
      fields: madeUpIcon.fields,
    });

    const firstIcon = (result: typeof activity | typeof explore) =>
      result.ok ? (result.content.fields as typeof madeUpIcon.fields).steps[0]?.icon : null;

    expect(firstIcon(activity)).toBe(DEFAULT_PROCESS_ICON);
    expect(firstIcon(explore)).toBe(DEFAULT_PROCESS_ICON);
  });

  it("rejects molecules that can't be built with at most triple bonds or are too big", () => {
    const quadrupleBond = structuredClone(fixtures.moleculeBuilder);
    quadrupleBond.fields = { elements: ["C"], formula: "C2" };

    const glucose = structuredClone(fixtures.moleculeBuilder);
    glucose.fields = { elements: ["C", "H", "O"], formula: "C6H12O6" };

    expect(issueCodes(quadrupleBond)).toStrictEqual(["inconsistentFields"]);
    expect(issueCodes(glucose)).toStrictEqual(["inconsistentFields"]);
  });

  it("runs a formula model's what-ifs, plot and comparison past its rules", () => {
    const scenario = engineModeFixtures.formulaModel.scenario;
    const projectile = engineModeFixtures.formulaModel.simulation;

    const unusedEvent = structuredClone(scenario);
    unusedEvent.fields.events = [...scenario.fields.events, { label: "Rain", name: "rain" }];

    const plotOnOutput = structuredClone(projectile);
    plotOnOutput.fields.plot = { x: "distance", y: "distance" };

    const farComparison = {
      ...fixtures.formulaModel,
      fields: { ...fixtures.formulaModel.fields, compareAt: 40 },
    };

    expect(issueCodes(unusedEvent)).toContain("missingInteraction");
    expect(issueCodes(plotOnOutput)).toContain("inconsistentFields");
    expect(issueCodes(farComparison)).toContain("inconsistentFields");
  });

  it("asks of each engine mode only the checks it can tie to what the learner does", () => {
    const polls = engineModeFixtures.randomSimulation.sampling;
    const dice = engineModeFixtures.combinationGrid.dice;

    expect(issueCodes({ ...fixtures.randomSimulation, check: numericCheck(0.25) })).toContain(
      "checkNotAllowed",
    );

    expect(issueCodes({ ...polls, check: numericCheck(0.5) })).toStrictEqual([]);

    expect(
      issueCodes({ ...dice, check: { explanation: "Here is why.", kind: "interaction" } }),
    ).toContain("checkNotAllowed");

    expect(
      issueCodes({
        ...polls,
        check: choiceCheck("Which poll spreads less?", [
          ["The bigger one", true],
          ["The smaller one", false],
        ]),
      }),
    ).toStrictEqual([]);
  });

  it("asks for a source only when a guess reveals cited data", () => {
    const cited = engineModeFixtures.guessReveal.cited;
    const { data: _data, ...uncited } = cited;
    const computed = validateActivity({ ...fixtures.guessReveal, data: exampleData });

    expect(issueCodes(uncited)).toContain("missingDataSource");
    expect(computed.ok && computed.content.data).toBeUndefined();
  });

  it("keeps two lines crossing, before and after the change", () => {
    const market = fixtures.lineCrossing;

    const parallel = structuredClone(market);
    parallel.fields.lines = market.fields.lines.map((line) => ({ ...line, slope: 1 }));

    const flatSideways = structuredClone(engineModeFixtures.lineCrossing.breakEven);

    flatSideways.fields.lines = [
      { id: "cost", intercept: 2000, label: "Cost", slope: 0 },
      { id: "revenue", intercept: 0, label: "Revenue", slope: 15 },
    ];

    flatSideways.fields.shift = { amount: 100, direction: "right", line: "cost" };

    const unknownLine = structuredClone(market);
    unknownLine.fields.shift = { ...market.fields.shift, line: "taxes" };

    expect(issueCodes(parallel)).toContain("inconsistentFields");
    expect(issueCodes(flatSideways)).toContain("missingInteraction");
    expect(issueCodes(unknownLine)).toContain("inconsistentFields");
  });

  it("keeps one gene's letter across a Punnett grid", () => {
    const twoGenes = structuredClone(fixtures.combinationGrid);
    twoGenes.fields.columns = { label: "Other parent", values: ["q", "q"] };

    expect(issueCodes(twoGenes)).toContain("inconsistentFields");
  });

  it("accepts a formula-mode pattern tester only when the solution gives every output", () => {
    const formula = {
      ...fixtures.patternTester,
      fields: {
        examples: [
          { inputs: [{ name: "A1", value: 40 }], output: 6 },
          { inputs: [{ name: "A1", value: 100 }], output: 15 },
        ],
        hints: [],
        mode: "formula",
        solution: "=A1*0.15",
        task: "Write a formula for a 15% tip.",
        tolerance: { kind: "absolute", value: 0.001 },
      },
    };

    expect(validateActivity(formula).ok).toBe(true);

    expect(
      issueCodes({ ...formula, fields: { ...formula.fields, solution: "=A1*0.2" } }),
    ).toContain("answerMismatch");
  });

  it("refuses formula examples whose inputs differ, so one formula can't mean two things", () => {
    const mixed = {
      ...fixtures.patternTester,
      fields: {
        examples: [
          {
            inputs: [
              { name: "a", value: 2 },
              { name: "b", value: 3 },
            ],
            output: 6,
          },
          { inputs: [{ name: "ab", value: 17 }], output: 17 },
        ],
        hints: [],
        mode: "formula",
        solution: "ab",
        task: "Multiply a by b.",
        tolerance: { kind: "absolute", value: 0 },
      },
    };

    expect(issueCodes(mixed)).toContain("inconsistentFields");
  });
});

function explored(id: ActivityTemplateId) {
  const { data, fields, template } = fixtures[id] as {
    data?: unknown;
    fields: unknown;
    template: string;
  };

  return asWritten({ data, fields, template });
}

const exploreIds = writtenExploreActivitySchema.options.map(
  (option) => option.shape.template.value,
);

describe(validateExploreActivity, () => {
  it.each(exploreIds)("accepts the %s fixture explored on an explanation screen", (id) => {
    const result = validateExploreActivity(explored(id));

    expect(result.ok ? [] : result.issues).toStrictEqual([]);
  });

  it("refuses templates that only work as a question", () => {
    expect(validateExploreActivity(explored("findError"))).toMatchObject({
      issues: [{ code: "unknownTemplate" }],
      ok: false,
    });

    expect(validateExploreActivity({ fields: {}, template: "confetti" }).ok).toBe(false);
    expect(validateExploreActivity("a map").ok).toBe(false);
  });

  it("runs the template's own rules and the data rule, with no check to verify", () => {
    const flatSlider = structuredClone(explored("formulaModel")) as {
      fields: { variables: { max: number; min: number }[] };
    };

    flatSlider.fields.variables = flatSlider.fields.variables.map((variable) => ({
      ...variable,
      max: 0,
      min: 0,
    }));

    const result = validateExploreActivity(flatSlider);
    const unsourced = validateExploreActivity({ ...explored("chartReader"), data: undefined });

    expect(result.ok ? [] : result.issues.map((item) => item.code)).toContain("missingInteraction");

    expect(unsourced.ok ? [] : unsourced.issues.map((item) => item.code)).toStrictEqual([
      "missingDataSource",
    ]);
  });
});
