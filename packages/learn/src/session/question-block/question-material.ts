import { type ItemSetView } from "@zoonk/core/library/items/item-set-view";
import { isLongText } from "../../questions/long-text";

export type QuestionMaterialKind = ItemSetView["kind"] | "map";

export function getQuestionMaterial(question: {
  set: Pick<ItemSetView, "kind" | "listening" | "text" | "visual"> | null;
}): { kind: QuestionMaterialKind; long: boolean } | null {
  const { set } = question;

  if (!set) {
    return null;
  }

  if (set.listening) {
    return { kind: "audio", long: false };
  }

  return { kind: set.visual?.kind === "map" ? "map" : set.kind, long: isLongText(set.text) };
}
