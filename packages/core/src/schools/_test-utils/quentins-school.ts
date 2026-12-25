import { vi } from "vitest";
import { type SeededName } from "../seed/seeded-ids";
import { type SeededSchool } from "../seed/write-school";
import { readYear } from "../years/saved-year";
import { makeOneSchool } from "./one-school";
import { writeDays } from "./term-marks";

export const QUENTIN = ["Quentin", "Shaw"] as const;
/** She may see how he's doing. */
export const MOTHER = ["Maya", "Shaw"] as const;
/** He may not, and still hears about absences. */
export const FATHER = ["Frank", "Shaw"] as const;

/** Quentin's math class in Brazil at the end of its last day, with nothing marked yet. The clock must be frozen. */
export async function makeQuentinsSchool({
  classmates = [],
  families = [],
}: { classmates?: readonly SeededName[]; families?: NonNullable<SeededSchool["families"]> } = {}) {
  const students = [QUENTIN, ...classmates];

  const school = await makeOneSchool({
    classes: [{ grade: "6", name: "6A", students, subjects: ["math"] }],
    families: [
      {
        children: [{ maySee: true, name: QUENTIN }],
        email: "mother@example.com",
        name: MOTHER,
        relation: "mother",
      },
      {
        children: [{ maySee: false, name: QUENTIN }],
        email: "father@example.com",
        name: FATHER,
        relation: "father",
      },
      ...families,
    ],
    place: "BR",
    // Students sign in only where two people are named to answer them.
    staff: [{ name: ["Carl", "Yoon"], role: "counselor" }],
    year: 2026,
  });

  const { rules } = await school.within((db) => readYear(db, school.yearId));
  vi.setSystemTime(new Date(`${rules.ends}T12:00:00Z`));
  await writeDays({ className: "6A", days: 5, missed: [], rules, school, students });
  return { school, termKeys: rules.terms.map(({ key }) => key) };
}
