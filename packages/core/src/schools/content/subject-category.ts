import { type CourseCategory } from "@zoonk/utils/categories";

/** Subject keys every place uses for the same thing. */
const CATEGORIES: Readonly<Record<string, CourseCategory>> = {
  art: "arts",
  biology: "science",
  chemistry: "science",
  computing: "tech",
  english: "languages",
  geography: "geography",
  history: "history",
  math: "math",
  music: "arts",
  physics: "science",
  portuguese: "languages",
  science: "science",
  spanish: "languages",
};

/** Where a subject's course is kept. Nobody browses it, so a place's own subject needs no line here. */
export function toCategory(subjectKey: string): CourseCategory {
  return CATEGORIES[subjectKey] ?? "society";
}
