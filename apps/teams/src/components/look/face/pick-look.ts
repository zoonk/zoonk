import {
  type ClothesColor,
  type FaceLook,
  type HairColor,
  type HairStyle,
  type SkinTone,
} from "./face-look";

/** What a practice says of the person in it. */
export type DrawnPerson = { age: number | null; gender: "man" | "woman"; name: string };

type Some<Option> = readonly [Option, ...Option[]];

const HAIR_OF: Readonly<
  Record<DrawnPerson["gender"], Readonly<Record<FaceLook["age"], Some<HairStyle>>>>
> = {
  man: {
    middle: ["crop", "sidePart", "quiff", "buzz", "curls", "tufts", "bald", "afro"],
    old: ["tufts", "sidePart", "bald", "crop", "curls"],
    young: ["crop", "quiff", "curls", "sidePart", "buzz", "afro"],
  },
  woman: {
    middle: ["bob", "waves", "bun", "long", "longCurls", "ponytail", "fringe", "sidePart", "afro"],
    old: ["setWaves", "bob", "bun", "curls", "waves", "sidePart"],
    young: ["long", "ponytail", "longCurls", "fringe", "bun", "braids", "bob", "afro", "waves"],
  },
};

const SKINS: Some<SkinTone> = ["light", "fair", "olive", "tan", "brown", "dark", "deep"];

const SHAPES = ["oval", "round", "long"] as const;
const CLOTHES = ["crew", "shirt", "vNeck", "hoodie", "blazer", "turtleneck"] as const;
/** Nobody whose name picks their clothes looks dressed for a stage. */
const OLD_CLOTHES = ["crew", "shirt", "vNeck", "blazer", "turtleneck"] as const;

const COLORS: Some<ClothesColor> = [
  "amber",
  "blue",
  "coral",
  "cream",
  "green",
  "navy",
  "pink",
  "teal",
  "violet",
];

const HAIR_COLORS_OF: Readonly<Record<"dark" | "light", Some<HairColor>>> = {
  dark: ["black", "darkBrown", "black", "brown"],
  light: ["brown", "blond", "darkBrown", "red", "black", "chestnut"],
};

const LIGHT_SKINS = new Set<SkinTone>(["fair", "light"]);

const OLD_FROM = 56;
const MIDDLE_FROM = 38;
/** In a hundred. */
const HAS_GLASSES = { middle: 35, old: 60, young: 22 } as const;
const HAS_BEARD = 50;
const HAS_EARRINGS = 35;
const HUNDRED = 100;

const FNV_START = 2_166_136_261;
const FNV_PRIME = 16_777_619;
const MIX = 13;

/** Each part of a look asks with a word of its own, so two people who share one part share no other. */
function toNumber(words: string): number {
  const hash = new TextEncoder()
    .encode(words)
    // oxlint-disable-next-line no-bitwise -- A hash is made of bits.
    .reduce((total, byte) => Math.imul(total ^ byte, FNV_PRIME), FNV_START);

  // oxlint-disable-next-line no-bitwise -- As above: the last bytes reach every bit.
  return Math.imul(hash ^ (hash >>> MIX), FNV_PRIME) >>> 0;
}

function getAge(age: number | null, chance: number): FaceLook["age"] {
  if (age === null) {
    return chance < HUNDRED / 2 ? "young" : "middle";
  }

  if (age >= OLD_FROM) {
    return "old";
  }

  return age >= MIDDLE_FROM ? "middle" : "young";
}

/** A look for anybody a practice only names, always the same one. It never guesses where they're from, or what they believe. */
export function pickLook({ age: years, gender, name }: DrawnPerson): FaceLook {
  const chanceOf = (part: string) => toNumber(`${part}:${name}`) % HUNDRED;

  function pick<Option>(part: string, options: Some<Option>): Option {
    return options[toNumber(`${part}:${name}`) % options.length] ?? options[0];
  }

  const age = getAge(years, chanceOf("age"));
  const skin = pick("skin", SKINS);
  const hair = pick("hair", HAIR_OF[gender][age]);
  const natural = pick("hair color", HAIR_COLORS_OF[LIGHT_SKINS.has(skin) ? "light" : "dark"]);
  const isMan = gender === "man";

  return {
    age,
    beard:
      isMan && chanceOf("beard") < HAS_BEARD
        ? pick("which beard", ["full", "short", "mustache", "goatee"])
        : undefined,
    clothes: pick("clothes", age === "old" ? OLD_CLOTHES : CLOTHES),
    clothesColor: pick("clothes color", COLORS),
    earrings: !isMan && chanceOf("earrings") < HAS_EARRINGS,
    glasses:
      chanceOf("glasses") < HAS_GLASSES[age]
        ? pick("which glasses", ["round", "square"])
        : undefined,
    hair,
    hairColor: age === "old" ? pick("gray", ["silver", "gray"]) : natural,
    shape: pick("shape", SHAPES),
    skin,
  };
}
