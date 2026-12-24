import { type Subject } from "@zoonk/learn/_components/subject-label";

/** A place names its own subjects; these are the ones our colors know. Any other takes the plain one. */
const SUBJECTS: Partial<Record<string, Subject>> = {
  art: "arts",
  arts: "arts",
  computing: "tech",
  english: "languages",
  geography: "geography",
  history: "history",
  language: "languages",
  math: "math",
  music: "arts",
  "physical-education": "health",
  portuguese: "languages",
  science: "science",
  "social-studies": "society",
};

export function getSchoolSubject(key: string | null): Subject {
  return (key && SUBJECTS[key]) || "general";
}
