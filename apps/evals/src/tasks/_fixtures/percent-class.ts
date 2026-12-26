import { type SchoolClass } from "@zoonk/ai/tasks/schools/school-class-schema";
import { SCHOOL_ITEMS } from "./school-items";

export const PERCENT_PARTS = [
  { asks: "Find a percent of a quantity as a rate per 100", code: SCHOOL_ITEMS.percent.code },
  {
    asks: "solve problems involving finding the whole, given a part and the percent",
    code: SCHOOL_ITEMS.percent.code,
  },
];

export const PERCENT_CLASS: SchoolClass = {
  activity: {
    answer: "Each square is worth the same share of the money, so I count squares.",
    groupSize: 2,
    groups: "Each draws their own square, and they compare after every step.",
    prepare: null,
    question: "If 100 squares are worth $40, what is one square worth?",
    safety: null,
    steps: [
      "Draw a 10 by 10 square and call the whole square $40.",
      "Predict how much 30 squares are worth, then work it out from 10 squares.",
      "Shade a part worth $6 and count its squares.",
    ],
    title: "One hundred squares",
    trouble: "A pair counts squares one by one. Ask what a full row is worth.",
  },
  ahead: "15 squares are worth $9. What is the whole square worth? $60.",
  behind: "Start from one row, already labeled 10%.",
  bring: [
    { thing: "Chalk", who: "class" },
    { thing: "1 sheet of squared paper", who: "student" },
  ],
  goal: "Find a percent of an amount, and the whole from a part, on a 10 by 10 square.",
  mistakes: [
    {
      ask: "Is 30% of $40 more or less than half of $40?",
      noticed: "Half is $20, so $30 is too much.",
      seen: "Says 30% of $40 is $30",
    },
    {
      ask: "If $6 is 20%, how many times does it fit in the whole?",
      noticed: "Five times, so the whole is $30.",
      seen: "Takes 20% of $6 when $6 is the part",
    },
  ],
  rooms: { projector: [], tablets: [] },
  steps: [
    {
      board: "Shoes $40, 30% off. Sweater $20, 50% off.",
      do: "Ask which sign saves more money. Count hands.",
      kind: "start",
      minutes: 6,
      say: "Which one saves you more dollars?",
      title: "Which saves more?",
      watch: "Hands for the sweater mean they compared only the percents.",
    },
    {
      board: null,
      do: "Give one sheet each and run the activity.",
      kind: "activity",
      minutes: 20,
      say: null,
      title: "One hundred squares",
      watch: "Pairs that use rows see 10% at once.",
    },
    {
      board: "30% of 40 is 30 of the 100 equal shares of 40.",
      do: "Compare two sheets with the same amount.",
      kind: "discuss",
      minutes: 8,
      say: "Why did both pairs get $12?",
      title: "Same shares",
      watch: "They point at 30 squares, not at the number 30.",
    },
    {
      board: null,
      do: "Give the worksheet.",
      kind: "practice",
      minutes: 10,
      say: null,
      title: "On your own",
      watch: "Exercises that give the part show who builds the whole.",
    },
    {
      board: null,
      do: "Read the questions. Then settle the two signs.",
      kind: "check",
      minutes: 6,
      say: "So which sign saves more?",
      title: "Quick check",
      watch: "Late answers are slow readers.",
    },
  ],
  title: "What a percent is worth",
};
