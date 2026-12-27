import "server-only";
import { eq, tables } from "@zoonk/db";
import { workInSchool } from "../access/work-in-school";
import { findPlace } from "../places/find-place";
import { startUniversity } from "../places/university";
import { seededId, seededPersonId, seededSubjectId } from "./seeded-ids";
import { type SeededSchool } from "./write-school";

const PLACE = "US";
const CALCULUS = "own-calculus-1";
const PROGRAMMING = "own-programming";

const at = (name: string) => `${name.toLowerCase()}@zoonk.test`;

/** A college, as "It's a university or a college" opens one: no grades and no families, and its own subjects. */
export const LARKFIELD: SeededSchool = {
  classes: [
    {
      grade: "university",
      name: "Calculus 1, A",
      room: ["projector"],
      students: [
        ["Bianca", "Teles"],
        ["Dmitri", "Volkov"],
        ["Esther", "Adjei"],
        ["Kenji", "Mori"],
        ["Leila", "Nasser"],
        ["Matteo", "Greco"],
        ["Saoirse", "Byrne"],
      ],
      subjects: [CALCULUS],
    },
    {
      grade: "university",
      name: "Programming, evening",
      students: [
        ["Anneke", "Visser"],
        ["Bilal", "Rahman"],
        ["Clara", "Jensen"],
        ["Emeka", "Obi"],
        ["Hye-jin", "Bae"],
      ],
      subjects: [PROGRAMMING],
    },
  ],
  color: "#0f766e",
  confirmed: true,
  help: { university: "on" },
  key: "larkfield",
  life: [
    { className: "Calculus 1, A", subject: CALCULUS },
    { className: "Programming, evening", subject: PROGRAMMING },
  ],
  name: "Larkfield College",
  place: PLACE,
  rules: {
    ...startUniversity(findPlace({ code: PLACE })),
    subjects: [
      { key: CALCULUS, name: { en: "Calculus 1" } },
      { key: PROGRAMMING, name: { en: "Introduction to programming" } },
    ],
  },
  staff: [
    { email: at("maud"), name: ["Maud", "Ellery"], role: "principal" },
    { email: at("reed"), name: ["Reed", "Castle"], role: "counselor", room: "Room 12" },
    {
      email: at("olive"),
      name: ["Olive", "Hart"],
      place: { inClass: "Calculus 1, A", subject: CALCULUS },
      role: "teacher",
    },
    {
      email: at("olive"),
      name: ["Olive", "Hart"],
      place: { inClass: "Programming, evening", subject: PROGRAMMING },
      role: "teacher",
    },
  ],
  timeZone: "America/New_York",
  year: 2026,
};

const MONDAY = 1;
const TUESDAY = 2;
const WEDNESDAY = 3;
const THURSDAY = 4;

const HOURS = [
  {
    meets: [MONDAY, WEDNESDAY].map((day) => ({ day, ends: "10:50", starts: "09:30" })),
    name: "Calculus 1, A",
    subject: CALCULUS,
  },
  {
    meets: [TUESDAY, THURSDAY].map((day) => ({ day, ends: "20:20", starts: "19:00" })),
    name: "Programming, evening",
    subject: PROGRAMMING,
  },
];

/** When its classes meet, and the email each student logs in with: their first name, like everybody else's. */
export async function seedUniversity(): Promise<void> {
  const { classes, key } = LARKFIELD;

  await workInSchool(seededId(key, "school"), async ({ db }) => {
    for (const { meets, ...taught } of HOURS) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db
        .update(tables.classSubjects)
        .set({ meets })
        .where(eq(tables.classSubjects.id, seededSubjectId(key, taught)));
    }

    await db
      .insert(tables.studentEmails)
      .values(
        classes.flatMap(({ students }) =>
          students.map((name) => ({
            address: at(name[0]),
            id: seededId(key, "email", ...name),
            personId: seededPersonId(key, name),
          })),
        ),
      )
      .onConflictDoNothing();
  });
}
