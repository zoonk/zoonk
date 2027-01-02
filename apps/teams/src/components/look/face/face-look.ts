/** Who somebody drawn is, in the few words the drawing needs. */
export type FaceLook = {
  age: "middle" | "old" | "young";
  beard?: "full" | "goatee" | "mustache" | "short";
  clothes: "blazer" | "crew" | "hoodie" | "shirt" | "turtleneck" | "vNeck";
  clothesColor: ClothesColor;
  earrings?: boolean;
  glasses?: "round" | "square";
  hair: HairStyle;
  hairColor: HairColor;
  /** The color of the `scarf` over their hair. */
  scarf?: ClothesColor;
  shape?: "long" | "oval" | "round";
  skin: SkinTone;
};

export type HairStyle =
  | "afro"
  | "bald"
  | "bob"
  | "braids"
  | "bun"
  | "buzz"
  | "crop"
  | "curls"
  | "fringe"
  | "long"
  | "longCurls"
  | "ponytail"
  | "quiff"
  | "scarf"
  | "setWaves"
  | "sidePart"
  | "tufts"
  | "waves";

export const CLOTHES_COLORS = {
  amber: "#f0a52c",
  blue: "#4d9ce6",
  coral: "#e8694f",
  cream: "#f6e7c4",
  green: "#6fa86a",
  navy: "#3c4a66",
  pink: "#e58fa6",
  teal: "#22877c",
  violet: "#8f7bd0",
} as const;

export type ClothesColor = keyof typeof CLOTHES_COLORS;

export const HAIR_COLORS = {
  black: "#29211f",
  blond: "#e3b562",
  brown: "#6b4229",
  chestnut: "#94552f",
  darkBrown: "#432c20",
  gray: "#a7a29c",
  red: "#cf5b30",
  silver: "#dcd8d0",
} as const;

export type HairColor = keyof typeof HAIR_COLORS;

/** From light to dark. */
export const SKIN_TONES = {
  brown: "#a96f45",
  dark: "#875639",
  deep: "#6e4530",
  fair: "#f6cfae",
  light: "#f9dcc6",
  olive: "#dba277",
  tan: "#c5855a",
} as const;

export type SkinTone = keyof typeof SKIN_TONES;

/** What stands behind them in a circle: light in the dark too, since their line is ink. */
export const FACE_GROUNDS: Readonly<Record<ClothesColor, string>> = {
  amber: "#e2edd6",
  blue: "#fdf0cf",
  coral: "#fbe9d2",
  cream: "#dbe7f8",
  green: "#fbe0d8",
  navy: "#fdeecb",
  pink: "#e6e9f6",
  teal: "#f6e3ee",
  violet: "#e9efdc",
};
