"use client";

import { useExtracted } from "next-intl";
import { type LearnKind } from "../_components/kind-tile";

/** A kind of study step in a word or two, for the spoken name of the next mark. */
export function useKindName() {
  const t = useExtracted("stepKinds");

  return (kind: LearnKind): string => {
    switch (kind) {
      case "lesson":
        return t("Lesson");
      case "review":
        return t({
          description: "[noun] Title or type label for a review activity.",
          message: "Review",
        });
      case "practice":
        return t({
          description: "[noun] Names the practice kind of study step.",
          message: "Practice",
        });
      case "mistakes":
        return t("Mistakes");
      case "mock":
        return t("Mock exam");
      case "challenge":
        return t("The Trickster");
      case "essay":
        return t("Writing");
      case "conversation":
        return t("Call");
      case "mindMap":
        return t("Mind maps");
      case "test":
        return t({
          description: "[step-kind] Names the kind of study step that is a test on every topic.",
          message: "Test",
        });
      default:
        return kind satisfies never;
    }
  };
}
