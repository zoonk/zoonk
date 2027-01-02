import { en } from "../_utils/localize";
import { option } from "./content";
import { ratiosCovers } from "./covers/ratios-covers";
import { ratiosItems } from "./ratios-items";
import { beforeRatiosItems, recipeItems } from "./ratios-more-items";
import { type SeedCourse, type SeedLesson } from "./types";

/** Its screens and drawing are a school unit's, as the writer made them. */
const matchingPaint: SeedLesson = {
  canDo: en("You'll scale a mix up and keep it the same."),
  description: en("Make more of a mix without changing it."),
  key: "matching-paint",
  minutes: 5,
  skills: ["equal-ratios"],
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
  covers: ratiosCovers,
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
