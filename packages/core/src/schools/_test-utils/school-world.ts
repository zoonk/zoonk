import { randomUUID } from "node:crypto";
import { type User, prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { vi } from "vitest";
import { mockAccountSession, mockSession } from "../../_test-utils/mock-session";
import {
  type SeededAdult,
  type SeededSchool,
  seededClassId,
  seededEnrollmentId,
  seededId,
  seededPersonId,
  seededSubjectId,
  writeSchool,
} from "../seed/write-school";
import { SCHOOL_SESSION_HEADER, digestToken } from "../sessions/school-session-token";
import { type GivenPlace, giveSchoolLesson, writeSchoolCourse } from "./seeded-lesson";

const FAR = new Date("2099-01-01");

/** Class 6A is the one everybody below has something to do with, and nobody has anything to do with 7B. */
const CLASSES = [
  {
    grade: "6",
    name: "6A",
    students: [
      ["Ava", "Moss"],
      ["Ben", "Ito"],
    ],
    subjects: ["math", "science"],
  },
  { grade: "7", name: "7B", students: [["Noah", "Reyes"]], subjects: ["math"] },
] as const satisfies SeededSchool["classes"];

const AVA = CLASSES[0].students[0];
const NOAH = CLASSES[1].students[0];

const STAFF = {
  coordinator: { name: ["Cora", "Bell"], role: "coordinator" },
  counselor: { name: ["Carl", "Yoon"], role: "counselor" },
  finance: { name: ["Fay", "Ortiz"], role: "finance" },
  former: { endedAt: new Date("2026-02-01"), name: ["Frida", "Holt"], role: "principal" },
  helper: { name: ["Hugo", "Lind"], place: { child: AVA }, role: "counselor" },
  homeroom: { name: ["Hana", "Katz"], place: { inClass: "6A" }, role: "teacher" },
  mathTeacher: {
    name: ["Marina", "Duarte"],
    place: { inClass: "6A", subject: "math" },
    role: "teacher",
  },
  office: { name: ["Olga", "Rossi"], role: "office" },
  principal: { name: ["Paula", "Nadar"], role: "principal" },
  substitute: { name: ["Sam", "Weiss"], place: { inClass: "6A" }, role: "substitute" },
} as const satisfies Record<string, SeededAdult>;

const FAMILIES = {
  father: { children: [{ maySee: false, name: AVA }], name: ["Frank", "Moss"], relation: "father" },
  mother: { children: [{ maySee: true, name: AVA }], name: ["Maya", "Moss"], relation: "mother" },
} as const;

export type Persona = keyof typeof FAMILIES | keyof typeof STAFF | "student" | "townOffice";

export const PERSONAS: readonly Persona[] = [
  "coordinator",
  "counselor",
  "father",
  "finance",
  "former",
  "helper",
  "homeroom",
  "mathTeacher",
  "mother",
  "office",
  "principal",
  "student",
  "substitute",
  "townOffice",
];

/** Everything a case may ask about, from one school. */
export type WorldPlace = {
  classId: string;
  classSubjectId: string;
  enrollmentId: string;
  given: GivenPlace;
  personId: string;
  schoolId: string;
};

function toPlace({
  className,
  key,
  student,
}: {
  className: string;
  key: string;
  student: readonly [string, string];
}): Omit<WorldPlace, "given"> {
  return {
    classId: seededClassId(key, className),
    classSubjectId: seededSubjectId(key, { name: className, subject: "math" }),
    enrollmentId: seededEnrollmentId(key, student),
    personId: seededPersonId(key, student),
    schoolId: seededId(key, "school"),
  };
}

type Account = Pick<User, "email" | "id" | "name">;

/** Signs in as an account whose session row is really there, since schools read it fresh. */
export async function signInToSchool(account: Account): Promise<string> {
  const session = await prisma.session.create({
    data: { expiresAt: FAR, token: randomUUID(), userId: account.id },
  });

  vi.mocked(headers).mockResolvedValue(new Headers());
  mockAccountSession({ sessionId: session.id, user: account });
  return session.id;
}

export function signOutOfSchool(): void {
  vi.mocked(headers).mockResolvedValue(new Headers());
  mockSession(null);
}

/** Signs in a child or a family with a session of their own. */
export async function signInWithSchoolSession({
  kind = "student",
  personId,
  schoolId,
}: {
  kind?: "family" | "student";
  personId: string;
  schoolId: string;
}): Promise<string> {
  const token = randomUUID();

  await prisma.schoolSession.create({
    data: { endsAt: FAR, kind, personId, schoolId, tokenDigest: digestToken(token) },
  });

  mockSession(null);
  vi.mocked(headers).mockResolvedValue(new Headers({ [SCHOOL_SESSION_HEADER]: token }));
  return token;
}

async function addAccounts<Key extends string>(
  keys: readonly Key[],
): Promise<Record<Key, Account>> {
  const users = await Promise.all(
    keys.map(async (key): Promise<[string, Account]> => [key, await userFixture({ name: key })]),
  );

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One account for each key.
  return Object.fromEntries(users) as Record<Key, Account>;
}

/**
 * Two schools of one town, a stranger's school and a practice space, with one person of every kind at the
 * first. `teacherAndParent` teaches 6A's math there and is a parent at the stranger's.
 */
export async function makeSchoolWorld() {
  const run = randomUUID();

  const keys = {
    home: `${run}-home`,
    practice: `${run}-practice`,
    sibling: `${run}-sibling`,
    stranger: `${run}-stranger`,
    town: `${run}-town`,
  };

  const accounts = await addAccounts([
    ...PERSONAS.filter((persona) => persona !== "student"),
    "practicePrincipal",
    "strangerPrincipal",
    "teacherAndParent",
  ]);

  const shared = { classes: CLASSES, place: "US-TX", timeZone: "America/Chicago", year: 2026 };
  const withoutEmail = Object.values(STAFF).filter(({ role }) => role !== "principal");

  await writeSchool({
    ...shared,
    classes: [],
    confirmed: true,
    key: keys.town,
    kind: "network",
    name: "Alder Creek schools",
    staff: [
      {
        email: accounts.townOffice.email,
        name: ["Tess", "Moreau"],
        place: { network: true },
        role: "townOffice",
      },
    ],
  });

  await writeSchool({
    ...shared,
    confirmed: true,
    families: Object.entries(FAMILIES).map(([persona, family]) => ({
      ...family,
      email: persona === "mother" ? accounts.mother.email : accounts.father.email,
    })),
    key: keys.home,
    name: "Riverside Middle School",
    parentKey: keys.town,
    staff: [
      ...Object.entries(STAFF).map(([persona, adult]) => ({
        ...adult,
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The keys of `STAFF` are its people.
        email: accounts[persona as keyof typeof STAFF].email,
      })),
      {
        email: accounts.teacherAndParent.email,
        name: ["Theo", "Park"],
        place: { inClass: "6A", subject: "math" },
        role: "teacher",
      },
    ],
  });

  await writeSchool({
    ...shared,
    confirmed: true,
    key: keys.sibling,
    name: "Hilltop Middle School",
    parentKey: keys.town,
    staff: [...withoutEmail, STAFF.principal],
  });

  await writeSchool({
    ...shared,
    confirmed: true,
    families: [
      {
        children: [{ maySee: true, name: AVA }],
        email: accounts.teacherAndParent.email,
        name: ["Theo", "Park"],
        relation: "father",
      },
    ],
    key: keys.stranger,
    name: "Harbor Academy",
    staff: [{ ...STAFF.principal, email: accounts.strangerPrincipal.email }, STAFF.counselor],
  });

  await writeSchool({
    ...shared,
    confirmed: false,
    key: keys.practice,
    name: "Someone's practice space",
    staff: [{ ...STAFF.principal, email: accounts.practicePrincipal.email }],
  });

  const course = await writeSchoolCourse();

  const giveIn = async (place: ReturnType<typeof toPlace>): Promise<WorldPlace> => ({
    ...place,
    given: await giveSchoolLesson(place, course),
  });

  const placeOf = (key: string) => giveIn(toPlace({ className: "6A", key, student: AVA }));

  const [home, homeElsewhere, practice, sibling, stranger] = await Promise.all([
    placeOf(keys.home),
    giveIn(toPlace({ className: "7B", key: keys.home, student: NOAH })),
    placeOf(keys.practice),
    placeOf(keys.sibling),
    placeOf(keys.stranger),
  ]);

  return {
    accounts,
    course,
    home,
    /** Another class and another child of the same school. */
    homeElsewhere,
    practice,
    sibling,
    /** Signs in as one of the first school's people. */
    signIn: (persona: Persona) =>
      persona === "student"
        ? signInWithSchoolSession({ personId: home.personId, schoolId: home.schoolId })
        : signInToSchool(accounts[persona]),
    staffId: (persona: keyof typeof STAFF) => seededPersonId(keys.home, STAFF[persona].name),
    stranger,
    townId: seededId(keys.town, "school"),
  };
}

export type SchoolWorld = Awaited<ReturnType<typeof makeSchoolWorld>>;
