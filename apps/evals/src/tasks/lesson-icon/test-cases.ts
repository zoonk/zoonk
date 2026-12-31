import { type TestCase } from "@/lib/types";
import { type LessonIconImageParams } from "@zoonk/ai/tasks/icons/lesson-icon-image";

export type LessonIconInput = Pick<LessonIconImageParams, "need">;

function iconCase({
  expectations,
  name,
  searchWords,
}: {
  expectations: string;
  name: string;
  searchWords: string[];
}): TestCase<never, LessonIconInput> {
  return {
    expectations,
    id: name.replaceAll(" ", "-"),
    language: "en",
    origin: "production",
    userInput: { need: { name, searchWords } },
  };
}

/** Names lessons asked for in production: the ones drawn wrong, then light and see-through ones. */
export const TEST_CASES = [
  iconCase({
    expectations: "A light, see-through bubble, never a dark or solid ball",
    name: "bubble",
    searchWords: ["round", "circle", "cavity"],
  }),
  iconCase({
    expectations: "A map with land, water or roads on it, never an empty folded sheet",
    name: "map",
    searchWords: ["country map", "outline", "geography"],
  }),
  iconCase({
    expectations:
      "One bead with the hole its string goes through, never a pair that reads as glasses",
    name: "bead",
    searchWords: ["beads", "glass bead", "craft"],
  }),
  iconCase({
    expectations: "A flag on its pole in no real country's colors",
    name: "flag",
    searchWords: ["banner", "national flag", "vexillology"],
  }),
  iconCase({
    expectations: "A particle, or the atom it sits in, with no face",
    name: "neutron",
    searchWords: ["neutral particle", "nucleus", "subatomic particle"],
  }),
  iconCase({
    expectations: "Thick lettering, never an object that has nothing to do with text",
    name: "bold text",
    searchWords: ["strong text", "typography", "bold lettering"],
  }),
  iconCase({
    expectations: "A sheet that lists what to pay, never banknotes",
    name: "bill",
    searchWords: ["invoice", "statement", "charge"],
  }),
  iconCase({
    expectations: "A piece of glass that light goes through, never a funnel or a blank dark tile",
    name: "filter",
    searchWords: ["light filter", "optical filter", "glass filter"],
  }),
  iconCase({
    expectations: "The fallopian tubes, on their own or beside the uterus",
    name: "tube",
    searchWords: ["fallopian tube", "uterine tube", "channel"],
  }),
  iconCase({
    expectations: "The two-legged compass that draws circles, never the one that points north",
    name: "compass",
    searchWords: ["drawing compass", "geometry", "circle"],
  }),
  iconCase({
    expectations: "A metal coil, never the season",
    name: "spring",
    searchWords: ["coil", "metal spring", "compression spring"],
  }),
  iconCase({
    expectations: "A sponge on its own, not one pressed between two plates",
    name: "sponge",
    searchWords: ["squeeze", "compression", "foam"],
  }),
  iconCase({
    expectations: "A sandwich with nothing painted around it",
    name: "sandwich",
    searchWords: ["snack", "food", "bread"],
  }),
  iconCase({
    expectations: "A pale, see-through cube of ice",
    name: "ice cube",
    searchWords: ["ice", "frozen water", "preservation"],
  }),
  iconCase({
    expectations: "A white or pale cloud",
    name: "cloud",
    searchWords: ["weather", "cloudy", "sky"],
  }),
  iconCase({
    expectations: "Harry Potter himself, never another boy or an object from his story",
    name: "harry potter",
    searchWords: ["boy wizard", "round glasses", "lightning scar", "black robe"],
  }),
];
