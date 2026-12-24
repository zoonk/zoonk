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
          en("Two more of each isn’t the same: 2 more cups is too little water for 2 more lemons."),
          en("Adds the same number to both amounts"),
        ),
        bankOption(
          en("3 lemons in 2 cups"),
          en("That’s the other way around, and much more sour."),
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
          en("They’re the same"),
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
  {
    content: {
      context: null,
      options: [
        bankOption(en("$24"), en("Three times the notebooks cost three times as much.")),
        bankOption(
          en("$18"),
          en("Adding 10 to both isn’t the same as three times each."),
          en("Adds the same number to both amounts"),
        ),
        bankOption(
          en("$16"),
          en("That’s for 10 notebooks: twice 5, not three times."),
          en("Multiplies the two amounts by different numbers"),
        ),
        bankOption(
          en("$40"),
          en("That’s 5 times 8. The price of 15 is 3 times 8."),
          en("Multiplies the two numbers it sees"),
        ),
      ],
      question: en("5 notebooks cost $8. What do 15 cost?"),
    },
    difficulty: -1,
    format: "multipleChoice",
    key: "notebook-price",
    skill: "equal-ratios",
  },
  {
    content: {
      context: null,
      isTrue: true,
      misconception: en("Thinks more paint makes another color"),
      reason: en("Both doubled, so there’s the same red for each blue."),
      statement: en("2 red for 3 blue is the same mix as 4 red for 6 blue."),
    },
    difficulty: -1,
    format: "trueFalse",
    key: "double-both",
    skill: "equal-ratios",
  },
  {
    content: {
      context: null,
      options: [
        bankOption(en("9 seconds"), en("Three times the steps take three times as long.")),
        bankOption(
          en("11 seconds"),
          en("Adding 8 to both changes the speed."),
          en("Adds the same number to both amounts"),
        ),
        bankOption(
          en("4 seconds"),
          en("That’s 12 divided by 3. Here 12 is 3 times 4."),
          en("Divides the two numbers it sees"),
        ),
      ],
      question: en("4 steps take 3 seconds. How long do 12 steps take?"),
    },
    difficulty: -1,
    format: "multipleChoice",
    key: "marching-steps",
    skill: "equal-ratios",
  },
  {
    content: {
      context: null,
      options: [
        bankOption(en("17.5 km"), en("1 cm is 2.5 km, and 7 of them make 17.5.")),
        bankOption(
          en("10 km"),
          en("Adding 5 to both isn’t the map’s scale."),
          en("Adds the same number to both amounts"),
        ),
        bankOption(
          en("35 km"),
          en("That would be 5 km for each centimeter. It’s 2.5."),
          en("Multiplies the two numbers it sees"),
        ),
        bankOption(
          en("12 km"),
          en("That’s 7 and 5 added. Find 1 cm first."),
          en("Adds the two numbers it sees"),
        ),
      ],
      question: en("On a map, 2 cm is 5 km. How far is 7 cm?"),
    },
    difficulty: 0,
    format: "multipleChoice",
    key: "map-scale",
    skill: "equal-ratios",
  },
  {
    content: {
      context: null,
      isTrue: false,
      misconception: en("Adds the same number to both amounts"),
      reason: en("5 for 7 has more juice in each cup than 3 for 5."),
      statement: en(
        "If you add 2 cups of juice and 2 of water to 3 of juice and 5 of water, it tastes the same.",
      ),
    },
    difficulty: 0,
    format: "trueFalse",
    key: "add-two",
    skill: "equal-ratios",
  },
  {
    content: {
      context: null,
      options: [
        bankOption(en("20"), en("12 boys are 4 groups of 3, so 8 girls, and 20 in all.")),
        bankOption(
          en("8"),
          en("That’s the girls. The question asks for everyone."),
          en("Answers with one part instead of the whole"),
        ),
        bankOption(
          en("18"),
          en("That’s 6 more than 12. Each group of 3 boys brings 2 girls."),
          en("Compares the part with the whole"),
        ),
      ],
      question: en(
        "A class has 2 girls for every 3 boys. There are 12 boys. How many students are there?",
      ),
    },
    difficulty: 0,
    format: "multipleChoice",
    key: "class-ratio",
    skill: "equal-ratios",
  },
  {
    content: {
      context: null,
      options: [
        bankOption(en("24 km"), en("15 minutes are 6 km, so 60 minutes are 24.")),
        bankOption(
          en("33 km"),
          en("Adding 15 to both isn’t the same speed."),
          en("Adds the same number to both amounts"),
        ),
        bankOption(
          en("27 km"),
          en("That’s one and a half times 18. An hour is 4 parts of 15, not 4 and a half."),
          en("Uses a scale that’s close but wrong"),
        ),
      ],
      question: en(
        "Ana rides 18 km in 45 minutes. At that speed, how far does she get in an hour?",
      ),
    },
    difficulty: 1,
    format: "multipleChoice",
    key: "cyclists",
    skill: "equal-ratios",
  },
  {
    content: {
      context: null,
      options: [
        bankOption(en("3 of mango to 4 of milk"), en("For 20 of milk, it has 15 of mango.")),
        bankOption(
          en("7 of mango to 10 of milk"),
          en("It has more mango, but for 20 of milk it’s 14."),
          en("Compares one amount and forgets the other"),
        ),
        bankOption(
          en("2 of mango to 5 of milk"),
          en("For 20 of milk, it’s only 8."),
          en("Reads the ratio the other way around"),
        ),
        bankOption(
          en("1 of mango to 2 of milk"),
          en("For 20 of milk, it’s 10."),
          en("Thinks smaller numbers mix stronger"),
        ),
      ],
      question: en("Which mix has the most mango?"),
    },
    difficulty: 1,
    format: "multipleChoice",
    key: "best-mix",
    skill: "equal-ratios",
  },
];
