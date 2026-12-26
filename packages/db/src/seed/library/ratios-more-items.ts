import { en } from "../_utils/localize";
import { bankOption } from "./content";
import { type SeedItem } from "./types";

type Written = {
  /** The wrong ones, each with the mistake that leads there. */
  missed: readonly [text: string, reason: string, mistake: string][];
  question: string;
  right: readonly [text: string, reason: string];
};

function ask(
  { difficulty, key, skill }: Pick<SeedItem, "difficulty" | "key" | "skill">,
  { missed, question, right: [text, reason] }: Written,
): SeedItem {
  return {
    content: {
      context: null,
      options: [
        bankOption(en(text), en(reason)),
        ...missed.map(([wrong, why, mistake]) => bankOption(en(wrong), en(why), en(mistake))),
      ],
      question: en(question),
    },
    difficulty,
    format: "multipleChoice",
    key,
    skill,
  };
}

/** What this course's second lesson teaches. */
export const recipeItems: readonly SeedItem[] = [
  ask(
    { difficulty: -1, key: "salad-for-eight", skill: "scale-recipes" },
    {
      missed: [
        [
          "10 tomatoes",
          "4 more people need 6 more tomatoes, not 4 more.",
          "Adds the same number to both amounts",
        ],
        ["6 tomatoes", "That feeds the first 4 people.", "Keeps one amount the same"],
      ],
      question: "A salad for 4 people takes 6 tomatoes. How many tomatoes make it for 8?",
      right: ["12 tomatoes", "Twice the people, twice the tomatoes."],
    },
  ),
  ask(
    { difficulty: 0, key: "pancakes-for-six", skill: "scale-recipes" },
    {
      missed: [
        ["6 cups", "That's one cup each. Here 2 people share one cup.", "Uses one for each person"],
        ["2 cups", "2 cups feed 4 people.", "Stops one step short"],
      ],
      question: "Pancakes for 4 people take 2 cups of milk. How much milk makes them for 6?",
      right: ["3 cups", "Every 2 people take 1 cup, and 6 is three times 2."],
    },
  ),
  ask(
    { difficulty: 1, key: "soup-for-ten", skill: "scale-recipes" },
    {
      missed: [
        [
          "11 carrots",
          "4 more people don't need 4 more carrots each time.",
          "Adds the same number to both amounts",
        ],
        ["30 carrots", "3 carrots feed 2 people, not one.", "Multiplies by the number of people"],
      ],
      question: "Soup for 2 people takes 3 carrots. How many carrots make it for 10?",
      right: ["15 carrots", "10 is five times 2, so it takes five times 3."],
    },
  ),
  {
    content: {
      context: null,
      math: {
        answer: 9,
        commonMistakes: [
          {
            expression: "eggs + guests - people",
            misconception: en("Adds the same number to both amounts"),
            reason: en("8 more people don't need 8 more eggs."),
          },
        ],
        solution: "eggs * guests / people",
        steps: [
          {
            expression: "eggs * guests / people",
            text: en("{guests} is three times {people}, so it takes three times {eggs}: {result}."),
          },
        ],
        tolerance: { kind: "absolute", value: 0 },
        unit: null,
        variables: [
          { max: 3, min: 3, name: "eggs", step: 1, unit: null, value: 3 },
          { max: 4, min: 4, name: "people", step: 1, unit: null, value: 4 },
          { max: 12, min: 12, name: "guests", step: 1, unit: null, value: 12 },
        ],
      },
      question: en(
        "A cake for {people} people takes {eggs} eggs. How many eggs make it for {guests}?",
      ),
    },
    difficulty: 0,
    format: "numeric",
    key: "cake-for-twelve",
    skill: "scale-recipes",
  },
];

/** What a class brings to ratios from the years before, for the year's first test. */
export const beforeRatiosItems: readonly SeedItem[] = [
  ask(
    { difficulty: -1, key: "egg-boxes", skill: "multiplication-tables" },
    {
      missed: [
        ["10", "That's 6 and 4 put together, not 4 boxes of 6.", "Adds instead of multiplying"],
        ["20", "Count by sixes: 6, 12, 18, 24.", "Slips by one group in the table"],
      ],
      question: "A box holds 6 eggs. How many eggs are in 4 boxes?",
      right: ["24", "4 times 6 is 24."],
    },
  ),
  ask(
    { difficulty: 0, key: "missing-factor", skill: "multiplication-tables" },
    {
      missed: [
        ["48", "That's 56 take away 8. The question asks how many eights.", "Takes away instead"],
        ["6", "8 times 6 is 48, one eight short.", "Slips by one group in the table"],
      ],
      question: "8 times which number is 56?",
      right: ["7", "8 times 7 is 56."],
    },
  ),
  ask(
    { difficulty: 1, key: "rows-of-chairs", skill: "multiplication-tables" },
    {
      missed: [
        [
          "9",
          "9 rows of 9 is 81. There are still chairs left.",
          "Reads the size of a row as the number of rows",
        ],
        ["99", "108 take away 9 is 99, one row less.", "Takes away one group"],
      ],
      question: "108 chairs stand in rows of 9. How many rows are there?",
      right: ["12", "12 times 9 is 108."],
    },
  ),
  ask(
    { difficulty: -1, key: "pizza-left", skill: "part-of-a-whole" },
    {
      missed: [
        ["3/8", "That's what was eaten.", "Answers with the other part"],
        ["5/3", "It compares the two parts. The whole is all 8 slices.", "Compares part with part"],
      ],
      question: "A pizza has 8 slices and 3 are eaten. What part is left?",
      right: ["5/8", "5 of the 8 slices are left."],
    },
  ),
  ask(
    { difficulty: 0, key: "third-of-class", skill: "part-of-a-whole" },
    {
      missed: [
        ["21", "That takes 3 away from 24.", "Takes away the bottom number"],
        ["12", "That's half of 24.", "Splits in 2 instead of 3"],
      ],
      question: "A third of 24 students walk to school. How many walk?",
      right: ["8", "24 in 3 equal groups is 8 each."],
    },
  ),
  ask(
    { difficulty: 1, key: "whole-from-part", skill: "part-of-a-whole" },
    {
      missed: [
        ["9", "That's 3/4 of 12. Here 12 is the part.", "Takes the part of the part"],
        ["15", "That adds 3. One quarter is 4 books.", "Adds the top number"],
      ],
      question: "Amara read 12 books, which is 3/4 of the shelf. How many books are on the shelf?",
      right: ["16", "3 quarters are 12, so one is 4 and four are 16."],
    },
  ),
  ask(
    { difficulty: -1, key: "two-pencils", skill: "prices-with-decimals" },
    {
      missed: [
        ["$1.10", "Only the cents doubled right. 1 dollar twice is 2.", "Forgets the dollars"],
        ["$2.10", "55 cents twice is 1 dollar and 10 cents.", "Drops the dollar the cents made"],
      ],
      question: "A pencil case costs $1.55. What do 2 cost?",
      right: ["$3.10", "2 dollars, and 1 dollar and 10 cents more."],
    },
  ),
  ask(
    { difficulty: 0, key: "change-from-five", skill: "prices-with-decimals" },
    {
      missed: [
        [
          "$2.25",
          "From $3.75 to $4 is 25 cents, and to $5 one dollar more.",
          "Goes a dollar too far",
        ],
        ["$1.35", "25 cents get you to $4, not 35.", "Borrows wrong in the cents"],
      ],
      question: "Bao pays for a $3.75 sandwich with $5. How much change comes back?",
      right: ["$1.25", "25 cents to $4, and $1 to $5."],
    },
  ),
  ask(
    { difficulty: 1, key: "one-of-six", skill: "prices-with-decimals" },
    {
      missed: [
        ["$0.07", "6 times 7 cents is 42 cents.", "Puts the point one place too far"],
        ["$7.00", "6 times 7 dollars is 42 dollars.", "Forgets the point"],
      ],
      question: "6 oranges cost $4.20. What does one cost?",
      right: ["$0.70", "6 times 70 cents is $4.20."],
    },
  ),
];
