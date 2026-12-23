import "server-only";
import { createHash } from "node:crypto";
import { type SchoolKind, prisma } from "@zoonk/db";
import { type ReadyRole } from "../access/roles";
import { workInSchool } from "../access/work-in-school";
import { openYear } from "../places/open-year";
import { type SeededContract, writeContract } from "./write-contract";

type Name = readonly [given: string, family: string];

/** Where a role reaches: the whole school when it's left out. */
type RolePlace = { child: Name } | { inClass: string; subject?: string } | { network: true };

export type SeededAdult = {
  /** Their account's address, for one who signs in with it. */
  email?: string;
  endedAt?: Date;
  name: Name;
  place?: RolePlace;
  role?: ReadyRole;
};

export type SeededFamily = SeededAdult & {
  children: readonly { maySee: boolean; name: Name }[];
  relation: string;
};

export type SeededClass = {
  grade: string;
  name: string;
  students: readonly Name[];
  subjects: readonly string[];
};

export type SeededSchool = {
  classes: readonly SeededClass[];
  color?: string;
  confirmed: boolean;
  /** Everything there is, when it's left out. A network's schools have its plan instead. */
  contract?: SeededContract | null;
  families?: readonly SeededFamily[];
  /** Makes every id below it, so writing it twice writes it once. */
  key: string;
  kind?: SchoolKind;
  name: string;
  parentKey?: string;
  place: string;
  staff: readonly SeededAdult[];
  timeZone: string;
  year: number;
};

/** Where a UUID puts its dashes, and the version and variant our database's ids carry. */
const UUID_PARTS = [
  { from: 0, prefix: "", to: 8 },
  { from: 8, prefix: "", to: 12 },
  { from: 12, prefix: "7", to: 15 },
  { from: 15, prefix: "8", to: 18 },
  { from: 18, prefix: "", to: 30 },
] as const;

/** The same id for the same words, in the shape the database gives one. */
export function seededId(...parts: readonly string[]): string {
  const hex = createHash("sha256").update(parts.join("\n")).digest("hex");
  return UUID_PARTS.map(({ from, prefix, to }) => `${prefix}${hex.slice(from, to)}`).join("-");
}

export function seededPersonId(key: string, name: Name): string {
  return seededId(key, "person", ...name);
}

export function seededClassId(key: string, name: string): string {
  return seededId(key, "class", name);
}

export function seededEnrollmentId(key: string, name: Name): string {
  return seededId(key, "enrollment", ...name);
}

export function seededSubjectId(key: string, { name, subject }: { name: string; subject: string }) {
  return seededId(key, "subject", name, subject);
}

function toPerson(key: string, name: Name) {
  const [givenName, familyName] = name;

  return {
    familyName: familyName || null,
    givenName,
    id: seededPersonId(key, name),
    searchName: name
      .join(" ")
      .normalize("NFD")
      .replaceAll(/\p{Diacritic}/gu, "")
      .toLowerCase(),
  };
}

function toRole(key: string, { endedAt, name, place, role }: SeededAdult) {
  const row = {
    endsAt: endedAt,
    id: seededId(key, "role", ...name, role ?? ""),
    personId: seededPersonId(key, name),
    role: role ?? "",
    startsAt: new Date("2020-01-01"),
  };

  if (!place) {
    return { ...row, reach: "school" as const };
  }

  if ("network" in place) {
    return { ...row, reach: "network" as const };
  }

  if ("child" in place) {
    return { ...row, reach: "student" as const, studentId: seededPersonId(key, place.child) };
  }

  const { inClass, subject } = place;

  return subject
    ? {
        ...row,
        classSubjectId: seededSubjectId(key, { name: inClass, subject }),
        reach: "classSubject" as const,
      }
    : { ...row, classId: seededClassId(key, inClass), reach: "schoolClass" as const };
}

const EVERYTHING: SeededContract = {
  endsOn: "2099-12-31",
  plan: "schoolAndLessons",
  startsOn: "2020-01-01",
};

async function writeSchoolRow(school: SeededSchool): Promise<string> {
  const id = seededId(school.key, "school");
  const helpers = school.staff.filter(({ role }) => role === "principal" || role === "counselor");

  await prisma.organization.createMany({
    data: { id, kind: "school", name: school.name, slug: `school-${id}` },
    skipDuplicates: true,
  });

  await prisma.school.createMany({
    data: {
      color: school.color,
      confirmedAt: school.confirmed ? new Date("2026-01-05") : null,
      id,
      kind: school.kind,
      name: school.name,
      parentId: school.parentKey && seededId(school.parentKey, "school"),
      place: school.place,
      settings: { helpers: helpers.map(({ name }) => seededPersonId(school.key, name)) },
      timeZone: school.timeZone,
    },
    skipDuplicates: true,
  });

  return id;
}

async function writeLogins(schoolId: string, { families = [], key, staff }: SeededSchool) {
  const adults = [...staff, ...families].flatMap(({ email, name }) =>
    email ? [{ email, name }] : [],
  );

  const users = await prisma.user.findMany({
    select: { email: true, id: true },
    where: { email: { in: adults.map(({ email }) => email) } },
  });

  const userIds = new Map(users.map(({ email, id }) => [email, id]));

  await prisma.schoolLogin.createMany({
    data: adults.flatMap(({ email, name }) => {
      const userId = userIds.get(email);
      return userId ? [{ personId: seededPersonId(key, name), schoolId, userId }] : [];
    }),
    skipDuplicates: true,
  });
}

/**
 * Writes one invented school: its year from its place's own rules, its classes, its people and who may do
 * what. A practice space gets no families, as in the product. Seeds and tests only.
 */
export async function writeSchool(seeded: SeededSchool): Promise<string> {
  const { classes, families = [], key, staff } = seeded;
  const id = await writeSchoolRow(seeded);
  const contract = seeded.contract ?? (seeded.contract === null ? null : EVERYTHING);

  if (contract && !seeded.parentKey) {
    await writeContract({
      contract,
      ids: {
        contractId: seededId(key, "contract"),
        organizationId: id,
        subscriptionId: seededId(key, "subscription"),
      },
      timeZone: seeded.timeZone,
    });
  }

  const opened = openYear({ code: seeded.place, year: seeded.year });

  if (!opened.ok) {
    throw new Error(`${seeded.name}'s year doesn't open: ${opened.issues.join(", ")}`);
  }

  const { rules } = opened;

  await workInSchool(id, async ({ db, school }) => {
    const students = classes.flatMap(({ students: names }) => names);

    const names = [
      ...students,
      ...staff.map(({ name }) => name),
      ...families.map(({ name }) => name),
    ];

    await db.schoolPerson.createMany({
      data: names.map((name) => toPerson(key, name)),
      skipDuplicates: true,
    });

    if (classes.length > 0) {
      const yearId = seededId(key, "year");

      await db.schoolYear.createMany({
        data: {
          endsOn: new Date(rules.ends),
          id: yearId,
          name: String(seeded.year),
          rules,
          startsOn: new Date(rules.starts),
          state: "open",
        },
        skipDuplicates: true,
      });

      await db.schoolClass.createMany({
        data: classes.map(({ grade, name }) => ({
          gradeKeys: [grade],
          id: seededClassId(key, name),
          name,
          yearId,
        })),
        skipDuplicates: true,
      });

      await db.classSubject.createMany({
        data: classes.flatMap(({ name, subjects }) =>
          subjects.map((subject) => ({
            classId: seededClassId(key, name),
            id: seededSubjectId(key, { name, subject }),
            subjectKey: subject,
          })),
        ),
        skipDuplicates: true,
      });

      await db.enrollment.createMany({
        data: classes.flatMap(({ grade, name, students: inClass }) =>
          inClass.map((student, index) => ({
            classId: seededClassId(key, name),
            gradeKey: grade,
            id: seededEnrollmentId(key, student),
            number: index + 1,
            personId: seededPersonId(key, student),
            startsOn: new Date(rules.starts),
          })),
        ),
        skipDuplicates: true,
      });
    }

    await db.schoolRole.createMany({
      data: [...staff, ...families].flatMap((adult) => (adult.role ? [toRole(key, adult)] : [])),
      skipDuplicates: true,
    });

    if (school.keepsRecords) {
      await db.guardian.createMany({
        data: families.flatMap(({ children, name, relation }) =>
          children.map((child) => ({
            adultId: seededPersonId(key, name),
            childId: seededPersonId(key, child.name),
            getsMessages: child.maySee,
            mayPickUp: child.maySee,
            maySee: child.maySee,
            relation,
          })),
        ),
        skipDuplicates: true,
      });
    }
  });

  await writeLogins(id, seeded);
  return id;
}
