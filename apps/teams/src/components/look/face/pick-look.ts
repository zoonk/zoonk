import { type PracticeLook, type PracticePerson } from "@zoonk/core/practice/practice-person";
import {
  type ClothesColor,
  type FaceLook,
  type HairColor,
  type HairStyle,
  type SkinTone,
} from "./face-look";
import { READY_LOOKS } from "./ready-looks";

/** What a practice says of the person in it. */
export type DrawnPerson = Pick<PracticePerson, "age" | "face" | "gender" | "look" | "name">;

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

/** The hair a writer said, as the drawing has it. */
const HAIR_SAID: Readonly<
  Record<
    NonNullable<PracticeLook["hair"]>,
    Readonly<Record<DrawnPerson["gender"], Some<HairStyle>>>
  >
> = {
  bald: { man: ["bald", "tufts"], woman: ["buzz"] },
  bun: { man: ["bun"], woman: ["bun"] },
  curly: { man: ["curls", "afro"], woman: ["longCurls", "curls"] },
  long: { man: ["long"], woman: ["long", "braids"] },
  medium: { man: ["sidePart", "quiff"], woman: ["bob", "fringe"] },
  ponytail: { man: ["ponytail"], woman: ["ponytail"] },
  short: { man: ["crop", "sidePart", "buzz"], woman: ["sidePart", "curls"] },
  wavy: { man: ["quiff"], woman: ["waves"] },
};

const HAIR_COLOR_SAID: Readonly<Record<NonNullable<PracticeLook["hairColor"]>, Some<HairColor>>> = {
  black: ["black"],
  blond: ["blond"],
  brown: ["brown", "darkBrown", "chestnut"],
  gray: ["gray"],
  red: ["red"],
  white: ["silver"],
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

const GRAYS: Some<HairColor> = ["silver", "gray"];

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

/**
 * One of ours as it was drawn, or a look for anybody else, always the same one: what the practice says of them,
 * and the rest by their name. It never guesses where they're from, or what they
 * believe.
 */
export function pickLook({ age: years, face, gender, look: said, name }: DrawnPerson): FaceLook {
  if (face) {
    return READY_LOOKS[face];
  }

  const chanceOf = (part: string) => toNumber(`${part}:${name}`) % HUNDRED;

  function pick<Option>(part: string, options: Some<Option>): Option {
    return options[toNumber(`${part}:${name}`) % options.length] ?? options[0];
  }

  const age = getAge(years, chanceOf("age"));
  const skin = pick("skin", SKINS);
  const hair = pick("hair", said?.hair ? HAIR_SAID[said.hair][gender] : HAIR_OF[gender][age]);
  const natural = pick("hair color", HAIR_COLORS_OF[LIGHT_SKINS.has(skin) ? "light" : "dark"]);
  const isMan = gender === "man";
  // Nobody's drawn with what the practice says they haven't.
  const hasBeard = isMan && (said ? said.beard : chanceOf("beard") < HAS_BEARD);
  const hasGlasses = said ? said.glasses : chanceOf("glasses") < HAS_GLASSES[age];
  const ofAge = age === "old" ? pick("gray", GRAYS) : natural;

  return {
    age,
    beard: hasBeard ? pick("which beard", ["full", "short", "mustache", "goatee"]) : undefined,
    clothes: pick("clothes", age === "old" ? OLD_CLOTHES : CLOTHES),
    clothesColor: pick("clothes color", COLORS),
    earrings: !isMan && chanceOf("earrings") < HAS_EARRINGS,
    glasses: hasGlasses ? pick("which glasses", ["round", "square"]) : undefined,
    hair,
    hairColor: said?.hairColor ? pick("hair color", HAIR_COLOR_SAID[said.hairColor]) : ofAge,
    shape: pick("shape", SHAPES),
    skin,
  };
}
