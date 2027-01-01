import { type PracticeFaceName } from "@zoonk/core/practice/practice-person";
import { type FaceLook, type HairStyle } from "./face-look";

/** Hair none of the faces somebody at work can pick has (`PICKED_FACES`), so no customer looks like a colleague. */
type CustomerHair = Extract<HairStyle, "bob" | "buzz" | "curls" | "ponytail" | "quiff" | "waves">;

/** Whoever is in one of our own practices, by its id (`person.face`): the same face in every language. */
export const READY_LOOKS = {
  "first-call": {
    age: "middle",
    clothes: "blazer",
    clothesColor: "navy",
    hair: "bob",
    hairColor: "darkBrown",
    shape: "oval",
    skin: "olive",
  },
  "hard-feedback": {
    age: "young",
    clothes: "crew",
    clothesColor: "violet",
    hair: "ponytail",
    hairColor: "darkBrown",
    skin: "tan",
  },
  "no-to-a-raise": {
    age: "young",
    beard: "full",
    clothes: "shirt",
    clothesColor: "blue",
    hair: "buzz",
    hairColor: "black",
    skin: "brown",
  },
  "refund-after-45-days": {
    age: "young",
    clothes: "crew",
    clothesColor: "teal",
    hair: "quiff",
    hairColor: "brown",
    shape: "long",
    skin: "fair",
  },
  "sofa-arrived-torn": {
    age: "old",
    clothes: "vNeck",
    clothesColor: "coral",
    hair: "bob",
    hairColor: "gray",
    shape: "long",
    skin: "fair",
  },
  "strangers-address": {
    age: "middle",
    clothes: "turtleneck",
    clothesColor: "green",
    hair: "waves",
    hairColor: "blond",
    shape: "round",
    skin: "light",
  },
  "told-about-harassment": {
    age: "young",
    clothes: "hoodie",
    clothesColor: "amber",
    earrings: true,
    hair: "curls",
    hairColor: "black",
    skin: "dark",
  },
  "too-expensive": {
    age: "middle",
    clothes: "shirt",
    clothesColor: "amber",
    earrings: true,
    glasses: "square",
    hair: "waves",
    hairColor: "chestnut",
    shape: "round",
    skin: "olive",
  },
} as const satisfies Readonly<Record<PracticeFaceName, FaceLook & { hair: CustomerHair }>>;
