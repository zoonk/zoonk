import { type ExploreActivityContent } from "@zoonk/core/library/activities/activity-templates";

/** An explored activity as its canvas reads it: with nothing asked. */
export function toCanvasContent<Content extends ExploreActivityContent>(content: Content) {
  return { ...content, check: { kind: "choice" as const, options: [], question: "" }, prompt: "" };
}

export function noAnswer() {
  return null;
}
