"use client";

import { useExtracted } from "next-intl";
import { type LearnKind } from "../_components/kind-tile";

/** A kind of study step in a word or two, for the chip over the next stop's title. */
export function useKindName() {
  const t = useExtracted("stepKinds");

  return (kind: LearnKind): string => {
    switch (kind) {
      case "lesson":
        return t("Lesson");
      case "review":
        return t("Review");
      case "practice":
        return t("Practice");
      case "mistakes":
        return t("Mistakes");
      case "mock":
        return t("Mock exam");
      case "challenge":
        return t("Challenge");
      case "essay":
        return t("Writing");
      case "conversation":
        return t("Call");
      case "mindMap":
        return t("Mind maps");
      default:
        return kind satisfies never;
    }
  };
}
