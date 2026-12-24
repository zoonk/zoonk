import { type SeenEdition } from "./course-draft";

export type Writing = SeenEdition["lessons"][number]["writing"];

export function isOnItsWay({ writing }: { writing: Writing }): boolean {
  return writing === "writing" || writing === "notStarted";
}
