import { tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { isOldEnoughToGetIn, letsStudentsIn } from "../access/lets-in";
import { type SchoolFacts } from "../access/school-facts";
import {
  type OwnAdmission,
  readAgeAlone,
  readLastAdmission,
  readOpenAdmission,
} from "./open-admission";

const ADMISSION_STATES = ["approved", "checking", "colleague", "filling", "notHere"] as const;
export type AdmissionState = (typeof ADMISSION_STATES)[number];

/** How the last one ended, for one that's filled in from the start again. */
const ADMISSION_ENDS = ["refused", "stopped"] as const;

const admissionSchema = z.object({
  colleague: z.object({ email: z.string(), name: z.string() }).nullable(),
  /** The teacher's address at their school, once a code proved it. */
  email: z.string().nullable(),
  /** From what age a student may be let in here. Null where nobody's age is asked. */
  from: z.int().nullable(),
  /** Why the last one is over, while no other was sent. */
  lastEnded: z.enum(ADMISSION_ENDS).nullable(),
  place: z
    .object({
      name: z.string(),
      officialSchoolId: z.string().nullable(),
      town: z.string().nullable(),
    })
    .nullable(),
  /**
   * `colleague` waits for them, `checking` for our team, and `notHere` is a place where nobody may ask. After `saidNo`,
   * whoever got the colleague's email isn't them, and only another colleague is asked for.
   */
  state: z.enum([...ADMISSION_STATES, "saidNo"]),
  /** Every class it has is too young, so approving it would let nobody in. */
  tooYoung: z.boolean(),
});

export type Admission = z.output<typeof admissionSchema>;

/** Where the teacher's request stands. One that was approved and lost one of its two people is to be filled in again. */
export async function readAdmissionState({
  db,
  now,
  open,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  open: OwnAdmission | null;
  school: SchoolFacts;
}): Promise<AdmissionState> {
  if (readAgeAlone(school) === null) {
    return "notHere";
  }

  if (!open?.acceptedAt) {
    return "filling";
  }

  if (open.approvedAt) {
    return (await letsStudentsIn({ db, now, school })) ? "approved" : "filling";
  }

  return open.colleagueSaidYesAt ? "checking" : "colleague";
}

function readEnd(last: OwnAdmission | null): Admission["lastEnded"] {
  if (last?.refusedAt) {
    return "refused";
  }

  return (last?.stoppedAt ?? last?.approvedAt) ? "stopped" : null;
}

/** Whether no class of a year that's open could let anybody in. A space with no class yet isn't one. */
export async function isTooYoung(db: SchoolsDb, school: SchoolFacts): Promise<boolean> {
  const classes = await db
    .selectDistinctOn([tables.schoolClasses.gradeKeys], {
      gradeKeys: tables.schoolClasses.gradeKeys,
    })
    .from(tables.schoolClasses);

  // What would open once it's approved.
  const approved = { ...school, admitsStudents: true };

  return (
    classes.length > 0 &&
    !classes.some(({ gradeKeys }) => isOldEnoughToGetIn({ gradeKeys, school: approved }))
  );
}

/** How far a teacher alone is with letting their students in. */
export const seeAdmission = defineSchoolRead({
  area: "settings",
  forChangers: true,
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeAdmission",
  output: admissionSchema,
  run: async ({ db, now, school }) => {
    const open = await readOpenAdmission(db);
    const state = await readAdmissionState({ db, now, open, school });
    const isOver = state === "filling" && open?.acceptedAt;
    const last = state === "filling" && (isOver || !open) ? await readLastAdmission(db) : null;
    const isSaidNo = Boolean(last?.colleagueSaidNoAt);
    const answered = isOver ? null : open;
    const shown = isSaidNo ? last : answered;

    return {
      colleague:
        shown?.colleagueEmail && shown.colleagueName
          ? { email: shown.colleagueEmail, name: shown.colleagueName }
          : null,
      email: shown?.email ?? null,
      from: readAgeAlone(school)?.from ?? null,
      lastEnded: shown ? null : readEnd(last),
      place: shown && {
        name: shown.schoolName,
        officialSchoolId: shown.officialSchoolId,
        town: shown.schoolTown,
      },
      state: isSaidNo ? ("saidNo" as const) : state,
      tooYoung: state !== "notHere" && (await isTooYoung(db, school)),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
