import { type Tone } from "@/components/marketing/poster-field";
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

/** A language's courses share one flag, so their colors take turns to tell them apart in the grid. */
const LANGUAGE_TONES: readonly CourseTone[] = ["mint", "sky", "peach"];

/** Primes that spread names alike in letters and length over the three colors. */
const SPREAD = 131;
const MOST_TURNS = 100_003;

export function getSubjectTone(subject: Subject): CourseTone {
  return SUBJECT_TONES[subject];
}

export function getCourseTone({ subject, title }: { subject: Subject; title: string }): CourseTone {
  let turn = 0;

  for (const letter of title) {
    turn = (turn * SPREAD + (letter.codePointAt(0) ?? 0)) % MOST_TURNS;
  }

  return (
    (subject === "languages" && LANGUAGE_TONES[turn % LANGUAGE_TONES.length]) ||
    getSubjectTone(subject)
  );
}
