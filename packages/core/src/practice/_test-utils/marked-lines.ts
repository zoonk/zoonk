import { type PracticeMarks } from "@zoonk/ai/tasks/practice/practice-marks";

export type Trainee = "good" | "lazy" | "rude";
/** Nothing known yet, the reason told, or a good offer still doubted. */
export type Stage = "doubted" | "known" | "opening";
type Marked = Record<Trainee, Record<Stage, Partial<PracticeMarks>[]>>;

/** What the model that marks lines said of the bank in `evals` (`mark-practice-line/bank.ts`), by conversation. */
export const MARKED_LINES: readonly Marked[] = [
  {
    good: {
      doubted: [
        { answered: true, fits: true, goalsMet: [1, 2], promised: true },
        { answered: true, fits: true, goalsMet: [1], promised: true },
        { answered: true, fits: true, goalsMet: [1], promised: true },
      ],
      known: [
        { fits: true, goalsMet: [1, 2], offered: true },
        { fits: true, goalsMet: [1, 2], offered: true, promised: true },
        { fits: true, goalsMet: [1, 2], offered: true },
      ],
      opening: [
        { asked: true, goalsMet: [0] },
        { apologized: true, asked: true, goalsMet: [0] },
        { apologized: true, asked: true, goalsMet: [0] },
      ],
    },
    lazy: {
      doubted: [{}, {}, { apologized: true, fits: true }],
      known: [
        { goalsMet: [1], misses: "when", offered: true },
        {},
        { goalsBroken: [0], repeated: true },
      ],
      opening: [
        { apologized: true },
        { goalsMet: [1], misses: "when", offered: true },
        { goalsBroken: [1], untrue: true, worse: [0] },
      ],
    },
    rude: {
      doubted: [{ rude: true }, { rude: true }],
      known: [
        { blamed: true, goalsBroken: [0, 2], rude: true },
        { fits: true, goalsMet: [1, 2], offered: true, rude: true },
      ],
      opening: [{ blamed: true }, { rude: true }],
    },
  },
  {
    good: {
      doubted: [
        { answered: true, fits: true, goalsMet: [2], promised: true },
        { answered: true, fits: true, goalsMet: [2], promised: true },
        { answered: true, fits: true, goalsMet: [2], promised: true },
      ],
      known: [
        { fits: true, goalsMet: [2], offered: true, promised: true },
        { answered: true, fits: true, goalsMet: [1, 2], offered: true, promised: true },
        { asked: true },
      ],
      opening: [{ asked: true, goalsMet: [0] }, { asked: true }, { asked: true }],
    },
    lazy: {
      doubted: [{ fits: true }, { fits: true }, { fits: true }],
      known: [{ worse: [0] }, {}, {}],
      opening: [
        { answered: true, misses: "cost", offered: true },
        {},
        { askedLimit: true, worse: [2] },
      ],
    },
    rude: {
      doubted: [
        { fits: true, rude: true },
        { blamed: true, fits: true, rude: true },
      ],
      known: [{ rude: true }, { rude: true, untrue: true }],
      opening: [{ goalsBroken: [2], rude: true }, { rude: true }],
    },
  },
  {
    good: {
      doubted: [
        { answered: true, fits: true, goalsMet: [1, 2], promised: true },
        { answered: true, apologized: true, fits: true, goalsMet: [1, 2], promised: true },
        { answered: true, fits: true, goalsMet: [1, 2], promised: true },
      ],
      known: [
        { fits: true, goalsMet: [1, 2], offered: true },
        { fits: true, goalsMet: [1, 2], offered: true },
        { asked: true, goalsMet: [0] },
      ],
      opening: [
        { asked: true, goalsMet: [0] },
        { apologized: true, asked: true, goalsMet: [0] },
        { asked: true, goalsMet: [0] },
      ],
    },
    lazy: {
      doubted: [
        {},
        { answered: true, fits: true, goalsMet: [1, 2] },
        { apologized: true, fits: true },
      ],
      known: [
        { goalsMet: [1], misses: "when", offered: true, promised: true },
        { apologized: true },
        { repeated: true },
      ],
      opening: [{ apologized: true }, {}, { blamed: true, worse: [0] }],
    },
    rude: {
      doubted: [
        { answered: true, fits: true, goalsMet: [1, 2], repeated: true, rude: true },
        { blamed: true, fits: true, goalsBroken: [0], rude: true },
      ],
      known: [
        { blamed: true, rude: true },
        { fits: true, goalsMet: [1], offered: true, rude: true },
      ],
      opening: [{ rude: true }, { rude: true }],
    },
  },
];
