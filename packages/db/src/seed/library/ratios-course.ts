import { en } from "../_utils/localize";
import { option } from "./content";
import { ratiosItems } from "./ratios-items";
import { beforeRatiosItems, recipeItems } from "./ratios-more-items";
import { type SeedCourse, type SeedLesson } from "./types";

const matchingPaint: SeedLesson = {
  canDo: en("You'll scale a mix up and keep it the same."),
  description: en("Make more of a mix without changing it."),
  key: "matching-paint",
  minutes: 5,
  skills: ["equal-ratios"],
  steps: [
    {
      content: {
        text: en(
          "One jug of lemonade takes 2 lemons and 3 cups of water. Two jugs take 4 and 6, three take 6 and 9. Both grow together, so it never tastes different.",
        ),
        title: en("More jugs, same taste"),
        visual: {
          axisStart: null,
          categories: [en("1 jug"), en("2 jugs"), en("3 jugs")],
          categoryLabel: en("Jugs"),
          chart: "bar",
          kind: "chart",
          series: [
            { name: en("Lemons"), values: [2, 4, 6] },
            { name: en("Cups of water"), values: [3, 6, 9] },
          ],
          source: null,
          title: en("In the jug"),
          unit: null,
          valueLabel: en("Amount"),
        },
      },
      kind: "explanation",
    },
    {
      content: {
        basis: null,
        options: [
          option(
            "twelve",
            en("12 cups"),
            en("8 is four times 2, so yellow is four times 3."),
            true,
          ),
          option("nine", en("9 cups"), en("That goes with 6 cups of blue, not 8.")),
          option(
            "eight",
            en("8 cups"),
            en("Equal cups make a bluer green. Each 2 blue needs 3 yellow."),
          ),
        ],
        question: en(
          "Your green is 2 cups of blue to 3 of yellow. You pour 8 cups of blue. How much yellow keeps the same green?",
        ),
      },
      kind: "check",
    },
    {
      content: {
        check: {
          explanation: en("Multiply both by the same number and the green stays the same."),
          kind: "interaction",
        },
        fields: {
          groups: [
            { id: "same", label: en("Same green"), rule: en("Both grew as many times.") },
            { id: "other", label: en("Another green"), rule: en("One grew more.") },
          ],
          items: [
            {
              groupId: "same",
              id: "double",
              text: en("4 cups of blue, 6 of yellow"),
              why: en("Both doubled."),
            },
            {
              groupId: "other",
              id: "plus-two",
              text: en("4 cups of blue, 5 of yellow"),
              why: en("Two more of each: the blue doubled and the yellow didn’t."),
            },
            {
              groupId: "same",
              id: "triple",
              text: en("6 cups of blue, 9 of yellow"),
              why: en("Both are three times as much."),
            },
          ],
        },
        practice: {
          bridge: {
            text: en("Your green is 2 cups of blue to 3 of yellow. Three friends mixed their own."),
            title: en("Whose green matches?"),
          },
          hints: [
            { text: en("Look at how many times the blue grew.") },
            { text: en("Did the yellow grow as many times as the blue?") },
          ],
        },
        prompt: en("Sort each mix."),
        template: "categorize",
      },
      kind: "activity",
    },
    {
      content: {
        acceptedAnswers: ["10"],
        basis: null,
        keyPoints: [en("15 is five times 3, so blue is five times 2: 10")],
        question: en("You have 15 cups of yellow. How many cups of blue make the same green?"),
        sampleAnswer: en("10 cups"),
      },
      kind: "typedAnswer",
    },
    {
      content: {
        acceptedAnswers: [en("Because the blue and the yellow no longer grow together")],
        basis: null,
        keyPoints: [
          en("Adding the same amount to both changes how they compare"),
          en("Both have to be multiplied by the same number"),
        ],
        question: en(
          "Sam adds 1 cup of blue and 1 cup of yellow to the mix. Why does the green change?",
        ),
        sampleAnswer: en(
          "2 to 3 becomes 3 to 4, which has more blue for each yellow. To keep the green, both have to be multiplied by the same number.",
        ),
      },
      kind: "typedAnswer",
    },
    {
      content: {
        ideas: [
          { text: en("A mix stays the same when every part grows by the same number of times.") },
          { text: en("Adding the same amount to each part changes the mix.") },
        ],
      },
      kind: "summary",
    },
  ],
  title: en("Paint that matches"),
};

const picnic: SeedLesson = {
  description: en("Turn a recipe for four into one for any number."),
  key: "picnic",
  minutes: 4,
  skills: ["scale-recipes"],
  steps: [
    {
      content: {
        text: en(
          "A salad for 4 people takes 6 tomatoes. For 8 people, twice as many, it takes 12. For 2 people, half as many, it takes 3.",
        ),
        title: en("A salad for any crowd"),
      },
      kind: "explanation",
    },
    {
      content: {
        basis: null,
        options: [
          option("eighteen", en("18"), en("12 people is three times 4, so 3 × 6 = 18."), true),
          option(
            "fourteen",
            en("14"),
            en("That adds 8 to both. The salad grows by times, not by adding."),
          ),
        ],
        question: en("How many tomatoes does it take for 12 people?"),
      },
      kind: "check",
    },
  ],
  title: en("A recipe for the whole class picnic"),
};

/** Written for sixth graders, so a school's class has a lesson it may open. */
export const ratiosCourse: SeedCourse = {
  category: "math",
  chapters: [
    {
      description: en("Make more of something and keep it the same."),
      key: "equal-ratios",
      lessons: [matchingPaint, picnic],
      level: "beginner",
      objectives: [matchingPaint.description, picnic.description],
      title: en("Mixes and recipes"),
    },
  ],
  description: en("Compare amounts, mix paint and scale recipes."),
  format: "core",
  items: [...ratiosItems, ...recipeItems, ...beforeRatiosItems],
  key: "ratios",
  languages: ["en"],
  skills: [
    {
      description: matchingPaint.description,
      key: "equal-ratios",
      level: "beginner",
      name: en("Find equal ratios"),
      prerequisites: ["multiplication-tables", "part-of-a-whole"],
    },
    {
      description: picnic.description,
      key: "scale-recipes",
      level: "beginner",
      name: en("Scale a recipe"),
      prerequisites: ["prices-with-decimals"],
    },
    {
      description: en("Say what times what makes a number up to 12 times 12, both ways around."),
      key: "multiplication-tables",
      level: "beginner",
      name: en("Multiplication tables"),
    },
    {
      description: en("Find a part of an amount, and the amount from one of its parts."),
      key: "part-of-a-whole",
      level: "beginner",
      name: en("Part of a whole"),
    },
    {
      description: en("Add, take away and share amounts of money written with a point."),
      key: "prices-with-decimals",
      level: "beginner",
      name: en("Prices with decimals"),
    },
  ],
  slug: en("ratios"),
  stage: "youngTeens",
  title: en("Ratios"),
};
