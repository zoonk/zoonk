/* oxlint-disable no-magic-numbers -- Fixture content is literal lesson data. */
import { exampleData, explained, numericCheck, reasonedChoice } from "./activity-checks";
import { boardModes } from "./board-modes";
import { combinationGridModes } from "./combination-grid-modes";
import { budget, receipt } from "./fill-table";
import { patternTesterModes } from "./pattern-tester-modes";
import { playModes } from "./play";
import { repotting } from "./repotting";
import { indicators, response, rods } from "./scene";

export const engineModeFixtures = {
  board: boardModes,
  combinationGrid: combinationGridModes,
  fillTable: { budget, receipt },
  formulaModel: {
    calculator: {
      check: numericCheck(251.54, {
        explanation:
          "With $200 extra a month the loan is paid off in 251.54 months, about 9 years sooner than with no extra.",
        inputs: [{ name: "extra", value: 200 }],
        question: "How many months does it take with $200 extra a month?",
      }),
      fields: {
        outputs: [
          {
            formula: "-log(1 - 0.005 * 200000 / (1199 + extra)) / log(1.005)",
            id: "months",
            label: "Months to pay off",
          },
        ],
        variables: [
          {
            initial: 0,
            label: "Extra per month",
            max: 500,
            min: 0,
            name: "extra",
            step: 50,
            unit: "$",
          },
        ],
      },
      prompt: "Add an extra payment to the example mortgage.",
      template: "formulaModel",
    },
    repotting,
    scenario: {
      check: {
        ...numericCheck(1000, {
          explanation:
            "At $4 a cup the cart sells 1,000 cups and keeps $3 on each: $3,000. Take off $1,500 in costs and the $500 of extra rent and $1,000 is left.",
          question: "What is the monthly profit at $4 a cup with the higher rent?",
          unit: "$",
        }),
        inputs: [
          { name: "price", value: 4 },
          { name: "rentUp", value: 1 },
        ],
      },
      fields: {
        events: [{ label: "Rent goes up $500", name: "rentUp" }],
        outputs: [
          {
            formula: "(price - 1) * (2000 - 250 * price) - 1500 - 500 * rentUp",
            id: "profit",
            label: "Monthly profit",
            unit: "$",
          },
        ],
        title: "Coffee cart",
        variables: [
          {
            initial: 3,
            label: "Price per cup",
            max: 6,
            min: 2,
            name: "price",
            step: 0.5,
            unit: "$",
          },
        ],
      },
      prompt: "Turn on the rent increase.",
      template: "formulaModel",
    },
    simulation: {
      check: numericCheck(40.77, {
        explanation:
          "At 45° and 20 m/s the ball lands 40.77 m away, farther than at any other angle.",
        inputs: [{ name: "angle", value: 45 }],
        question: "How far away does the ball land at 45° and 20 m/s?",
        unit: "m",
      }),
      fields: {
        outputs: [
          {
            formula: "speed^2 * sin(rad(2 * angle)) / 9.81",
            id: "distance",
            label: "Lands at",
            unit: "m",
          },
          {
            formula: "(speed * sin(rad(angle)))^2 / (2 * 9.81)",
            id: "peak",
            label: "Peak height",
            unit: "m",
          },
        ],
        plot: { x: "angle", y: "distance" },
        title: "Projectile",
        variables: [
          {
            initial: 30,
            label: "Launch angle",
            max: 90,
            min: 0,
            name: "angle",
            step: 1,
            unit: "°",
          },
          { initial: 20, label: "Speed", max: 30, min: 5, name: "speed", step: 1, unit: "m/s" },
        ],
      },
      prompt: "Move the angle and watch where the ball lands.",
      template: "formulaModel",
    },
  },
  keyboardFretboard: {
    byEar: {
      check: explained("The sound is C followed by G."),
      fields: { byEar: true, instruments: ["piano"], target: { kind: "notes", notes: ["C", "G"] } },
      prompt: "Play the sound, then find its two notes on the keys.",
      template: "keyboardFretboard",
    },
    byEarChoice: {
      check: reasonedChoice("What did you hear?", [
        {
          isCorrect: false,
          reason: "A major has C♯ where A minor has C, which sounds brighter.",
          text: "A major chord",
        },
        {
          isCorrect: true,
          reason:
            "A minor has C where A major has C♯, a half step lower. That gives the darker sound.",
          text: "A minor chord",
        },
      ]),
      fields: {
        byEar: true,
        instruments: ["piano", "guitar"],
        target: { kind: "chord", quality: "minor", root: "A" },
      },
      prompt: "Play the chord. Does it sound major or minor?",
      template: "keyboardFretboard",
    },
    guitar: {
      check: explained("G major is G, B and D."),
      fields: { instruments: ["guitar"], target: { kind: "chord", quality: "major", root: "G" } },
      prompt: "Play a G major chord.",
      template: "keyboardFretboard",
    },
  },
  patternTester: patternTesterModes,
  play: playModes,
  randomSimulation: {
    sampling: {
      check: reasonedChoice("Asking 4 times the people makes the margin of error…", [
        {
          isCorrect: true,
          reason:
            "The margin shrinks with the square root of the sample: 4 times the people, half the margin.",
          text: "Half as big",
          value: 0.5,
        },
        {
          isCorrect: false,
          reason:
            "The margin shrinks more slowly than the sample grows: 4 times the people only halves it.",
          text: "A quarter as big",
          value: 0.25,
        },
        {
          isCorrect: false,
          reason: "A bigger sample lands closer to the town's true share, so the margin shrinks.",
          text: "The same",
          value: 1,
        },
      ]),
      data: exampleData,
      fields: {
        mode: "sampling",
        population: { kind: "proportion", proportion: 0.5 },
        populationLabel: "Example town",
        runs: 200,
        sampleSizes: [100, 400],
        sizeLabel: "People per sample",
      },
      prompt: "Poll the town 200 times with each sample size and see how far the results spread.",
      template: "randomSimulation",
    },
  },
  scene: {
    indicators,
    response,
    rods,
    rodsB: {
      ...rods,
      fields: {
        ...rods.fields,
        rounds: rods.fields.rounds.map((round) => ({
          ...round,
          variants: round.variants.toReversed(),
        })),
      },
    },
  },
};
