import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { type SchoolsDb } from "../access/in-schools";
import { ADMISSION_VERSIONS } from "../alone/admission-version";
import { findPlace } from "../places/find-place";
import { startUniversity } from "../places/university";
import {
  type SeededClass,
  seededClassId,
  seededEnrollmentId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "../seed/seeded-ids";
import { writeSchool } from "../seed/write-school";
import { signInToSchool } from "./sign-in";
import { withinSchool } from "./within-school";

const TEACHER = ["Teresa", "Orr"] as const;

/** 14 years old in the United States' own ages, and 12. */
export const EIGHTH = {
  grade: "8",
  name: "8A",
  students: [
    ["Iris", ""],
    ["Omar", ""],
  ],
  subjects: ["math"],
} as const satisfies SeededClass;

export const SEVENTH = {
  grade: "7",
  name: "7B",
  students: [["Noa", ""]],
  subjects: ["math"],
} as const satisfies SeededClass;

export const CALCULUS = {
  grade: "university",
  name: "Calculus 1",
  students: [["Kenji", ""]],
  subjects: [],
} as const satisfies SeededClass;

/** One teacher's own space, with nobody else in it and nothing asked yet. */
export async function makeTeacherAlone({
  classes = [EIGHTH, SEVENTH],
  isUniversity = false,
  place = "US",
}: { classes?: readonly SeededClass[]; isUniversity?: boolean; place?: string } = {}) {
  const key = randomUUID();
  const domain = `${key.slice(0, 8)}.k12.example`;
  const account = await userFixture({ name: TEACHER.join(" ") });

  const schoolId = await writeSchool({
    classes,
    confirmed: false,
    key,
    kind: "solo",
    name: "My classes",
    place,
    rules: isUniversity ? startUniversity(findPlace({ code: place })) : undefined,
    staff: [{ email: account.email, name: TEACHER, role: "teacherAlone" }],
    timeZone: "America/New_York",
    year: 2026,
  });

  await signInToSchool(account);

  return {
    account,
    /** An address at the school they teach at. */
    address: (name: string) => `${name}@${domain}`,
    classId: (name: string) => seededClassId(key, name),
    domain,
    enrollmentId: (name: string) => seededEnrollmentId(key, [name, ""]),
    personId: (name: string) => seededPersonId(key, [name, ""]),
    schoolId,
    signIn: () => signInToSchool(account),
    subjectId: (name: string, subject: string) => seededSubjectId(key, { name, subject }),
    teacherId: seededPersonId(key, TEACHER),
    within: <T>(run: (client: SchoolsDb) => Promise<T>) => withinSchool(schoolId, run),
    yearId: seededId(key, "year"),
  };
}

export type TeacherAlone = Awaited<ReturnType<typeof makeTeacherAlone>>;

/** As it is once a colleague said yes and our team approved it, with neither of them asked. */
export async function admitTeacherAlone(
  alone: Pick<TeacherAlone, "address" | "schoolId" | "teacherId" | "within">,
) {
  const { address, schoolId, teacherId, within } = alone;
  const colleague = await userFixture({ email: address("rita"), name: "Rita Bloom" });
  const now = new Date();

  const colleagueId = await within(async (client) => {
    const { id } = foundRow(
      await client
        .insert(tables.schoolPeople)
        .values({ familyName: "Bloom", givenName: "Rita", searchName: "rita bloom" })
        .returning({ id: tables.schoolPeople.id }),
    );

    await client
      .insert(tables.schoolRoles)
      .values({ personId: id, reach: "school", role: "colleague", startsAt: new Date(0) });

    await client
      .insert(tables.contacts)
      .values({ address: colleague.email, channel: "email", personId: id });

    return id;
  });

  await db
    .insert(tables.schoolLogins)
    .values({ personId: colleagueId, schoolId, userId: colleague.id });

  const { id: admissionId } = foundRow(
    await db
      .insert(tables.schoolAdmissions)
      .values({
        acceptedAt: now,
        acceptedByName: TEACHER.join(" "),
        approvedAt: now,
        askedById: teacherId,
        colleagueEmail: colleague.email,
        colleagueId,
        colleagueName: "Rita Bloom",
        colleagueSaidYesAt: now,
        email: address("teresa"),
        schoolId,
        schoolName: "Riverbend School",
        version: ADMISSION_VERSIONS.students,
      })
      .returning({ id: tables.schoolAdmissions.id }),
  );

  const { settings } = foundRow(
    await db.query.schools.findFirst({ columns: { settings: true }, where: { id: schoolId } }),
  );

  await db
    .update(tables.schools)
    .set({
      admitsStudentsAt: now,
      settings: { ...Object(settings), helperMinutes: 0, helpers: [teacherId, colleagueId] },
    })
    .where(eq(tables.schools.id, schoolId));

  return { admissionId, colleague, colleagueId };
}
