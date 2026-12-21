import { type Tone } from "@/lib/public/tones";
import { type Subject } from "@zoonk/learn/_components/subject-label";

export type CourseTone = Exclude<Tone, "paper">;

/** A course's color comes from its subject, so its poster in the grid and its own pages match. */
const SUBJECT_TONES: Readonly<Record<Subject, CourseTone>> = {
  arts: "peach",
  business: "violet",
  communication: "mint",
  culture: "peach",
  economics: "violet",
  engineering: "mint",
  exams: "blue",
  general: "sky",
  geography: "sky",
  health: "mint",
  history: "peach",
  languages: "mint",
  law: "peach",
  math: "sky",
  science: "violet",
  society: "sky",
  tech: "mint",
};

export function getCourseTone(subject: Subject): CourseTone {
  return SUBJECT_TONES[subject];
}
