import { en } from "../_utils/localize";
import { bankOption } from "./content";
import { type SeedItem } from "./types";

export const ratiosItems: readonly SeedItem[] = [
  {
    content: {
      context: null,
      options: [
        bankOption(
          en("4 lemons in 6 cups"),
          en("Both doubled, so every lemon still gets the same water."),
        ),
        bankOption(
          en("4 lemons in 5 cups"),
          en("Two more of each isn't the same: 2 more cups is too little water for 2 more lemons."),
          en("Adds the same number to both amounts"),
        ),
        bankOption(
          en("3 lemons in 2 cups"),
          en("That's the other way around, and much more sour."),
          en("Swaps the two amounts"),
        ),
      ],
      question: en("Which jug tastes the same as 2 lemons in 3 cups of water?"),
    },
    difficulty: -1,
    format: "multipleChoice",
    key: "same-lemonade",
    skill: "equal-ratios",
  },
  {
    content: {
      context: en("A green is 3 cups of blue to 5 cups of yellow."),
      options: [
        bankOption(en("10 cups"), en("6 is two times 3, so yellow is two times 5.")),
        bankOption(
          en("8 cups"),
          en("Adding 3 to both makes a bluer green. Blue doubled, so yellow doubles too."),
          en("Adds the same number to both amounts"),
        ),
        bankOption(
          en("5 cups"),
          en("That goes with 3 cups of blue. With more blue, it needs more yellow."),
          en("Keeps one amount the same"),
        ),
      ],
      question: en("How much yellow goes with 6 cups of blue?"),
    },
    difficulty: -1,
    format: "multipleChoice",
    key: "green-paint",
    skill: "equal-ratios",
  },
  {
    content: {
      context: en("A big bowl has 12 cups of oats and 8 cups of nuts."),
      options: [
        bankOption(
          en("3 cups of oats and 2 of nuts"),
          en("Both are divided by 4, so each bite is the same."),
        ),
        bankOption(
          en("6 cups of oats and 2 of nuts"),
          en("Oats were halved and nuts divided by 4, so it has fewer nuts in each bite."),
          en("Divides the two amounts by different numbers"),
        ),
        bankOption(
          en("8 cups of oats and 4 of nuts"),
          en("Taking 4 from both changes the mix. Divide both by the same number."),
          en("Subtracts the same number from both amounts"),
        ),
      ],
      question: en("Which is the same mix, in a smaller bowl?"),
    },
    difficulty: 0,
    format: "multipleChoice",
    key: "smaller-batch",
    skill: "equal-ratios",
  },
  {
    content: {
      context: en("Drink A has 3 spoons of sugar in 4 cups. Drink B has 5 spoons in 8 cups."),
      options: [
        bankOption(en("Drink A"), en("For 8 cups, A would have 6 spoons, and B has only 5.")),
        bankOption(
          en("Drink B"),
          en("It has more sugar, but also twice the water. For the same 8 cups, A has 6 spoons."),
          en("Compares one amount and forgets the other"),
        ),
        bankOption(
          en("They're the same"),
          en("Double A and you get 6 spoons in 8 cups. B has 5."),
          en("Thinks close amounts are equal ratios"),
        ),
      ],
      question: en("Which drink is sweeter?"),
    },
    difficulty: 1,
    format: "multipleChoice",
    key: "which-is-sweeter",
    skill: "equal-ratios",
  },
];
