import { BELT_COLORS_ORDER } from "@zoonk/utils/belt-level";
import { type ColorGroup } from "./color";

export const BELT_GROUP: ColorGroup = {
  id: "belts",
  intro:
    "A belt wears its color once reached: the learner's identity, tied beside the learner’s level, drawn with a stripe per level on the level page and the level earned screen (`LevelBelt`), every belt in its color on the rack, and on their buddy. Identity, not a meaning, so belts keep their full colors in every mode, the one place a strong color is the rule; nothing else borrows them. White and black take an outline where they'd vanish. The bar of Brain Power toward the next level is Brain Power's violet, not the belt's.",
  title: "Belts",
  tokens: BELT_COLORS_ORDER.map((belt) => ({
    meaning: `The ${belt} belt.`,
    name: `belt-${belt}`,
    use: "`Belt`, `LevelBelt`, and the buddy's belt. `BeltIndicator` still serves Admin.",
  })),
};
