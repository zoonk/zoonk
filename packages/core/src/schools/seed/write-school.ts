import "server-only";
import { type SchoolKind, db, tables } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { type SeededContract, seedContract } from "../../contracts/seed-contract";
import { type ReadyRole } from "../access/roles";
import { workInSchool } from "../access/work-in-school";
import { getRollComparison } from "../classes/roll-order";
import { toSchoolSearch } from "../official-schools/official-school";
import { findPlace } from "../places/find-place";
import { openYear } from "../places/open-year";
import { type AiHelp, type SchoolChanges } from "../places/place-schema";
import { type AiTool } from "../schools/school-settings";
import { followPlaceCurricula } from "../years/place-curricula";
import { nameYear } from "../years/saved-year";
import {
  type SeededClass,
  type SeededName,
  seededClassId,
  seededEnrollmentId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "./seeded-ids";
import { type ClassLife, writeClassLife } from "./write-class-life";

/** Where a role reaches: the whole school when it's left out. */
type RolePlace = { child: SeededName } | { inClass: string; subject?: string } | { network: true };

export type SeededAdult = {
  /** Their account's address, for one who signs in with it. */
  email?: string;
  endedAt?: Date;
  name: SeededName;
  /** Where the school writes to them. For the staff, their address is kept with it. */
  phone?: string;
  place?: RolePlace;
  role?: ReadyRole;
  /** Where students find them. */
  room?: string;
};

export type SeededFamily = SeededAdult & {
  children: readonly { maySee: boolean; name: SeededName }[];
  relation: string;
};

export type SeededSchool = {
  classes: readonly SeededClass[];
  color?: string;
  confirmed: boolean;
  /** Everything there is, when it's left out. A network's schools have its plan instead. */
  contract?: SeededContract | null;
  /** Its year, for one that has classes whatever day it's seeded. Its place's own when it's left out. */
  dates?: { ends: string; starts: string };
  families?: readonly SeededFamily[];
  /** Makes every id below it, so writing it twice writes it once. */
  key: string;
  kind?: SchoolKind;
  /** Classes with ordinary days behind them. */
  life?: readonly ClassLife[];
  /** Days it has classes on that its place gives no class, as a school makes up for a lost one. */
  makeUpDays?: readonly string[];
  name: string;
  parentKey?: string;
  place: string;
  /** What this school decided for itself, over its place's own rules. */
  rules?: SchoolChanges;
  staff: readonly SeededAdult[];
  /** What it lets a teacher ask AI to do. */
  tools?: readonly AiTool[];
  /** What its students may do with AI, by grade. */
  help?: Readonly<Record<string, AiHelp>>;
  timeZone: string;
  year: number;
};

function toPerson(key: string, name: SeededName) {
  const [givenName, familyName] = name;

  return {
    familyName: familyName || null,
    givenName,
    id: seededPersonId(key, name),
    searchName: toSchoolSearch(...name),
  };
}

function toRole(key: string, { endedAt, name, place, role }: SeededAdult) {
  const row = {
    endsAt: endedAt,
    id: seededId(key, "role", ...name, role ?? "", JSON.stringify(place ?? null)),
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

const toNamed = ([givenName, familyName]: SeededName) => ({
  familyName: familyName || null,
  givenName,
});

/** A class's numbers follow its names where the place keeps its lists by number, as an import gives them. */
function sortByNumber(
  students: readonly SeededName[],
  { place, rules }: Pick<SeededSchool, "place" | "rules">,
): SeededName[] {
  const { languages, rollOrder } = findPlace({ changes: rules, code: place });
  const compare = getRollComparison({ language: languages[0], rollOrder });

  return rollOrder === "number"
    ? students.toSorted((a, b) => compare(toNamed(a), toNamed(b)))
    : [...students];
}

const EVERYTHING: SeededContract = {
  endsOn: "2099-12-31",
  plan: "schoolAndLessons",
  startsOn: "2020-01-01",
};

async function writeSchoolRow(school: SeededSchool): Promise<string> {
  const id = seededId(school.key, "school");

  // Whoever students talk to first, then who stands in. Someone here for one child isn't everybody's.
  const helpers = (["counselor", "principal"] as const).flatMap((kind) =>
    school.staff.filter(({ place, role }) => role === kind && !place),
  );

  const helperPlaces = helpers.flatMap(({ name, room }) =>
    room ? [[seededPersonId(school.key, name), room] as const] : [],
  );

  await db
    .insert(tables.organizations)
    .values({ id, kind: "school", name: school.name, slug: `school-${id}` })
    .onConflictDoNothing();

  await db
    .insert(tables.schools)
    .values({
      color: school.color,
      confirmedAt: school.confirmed ? new Date("2026-01-05") : null,
      id,
      kind: school.kind,
      name: school.name,
      parentId: school.parentKey && seededId(school.parentKey, "school"),
      place: school.place,
      settings: {
        ai: school.help ?? {},
        aiTools: Object.fromEntries((school.tools ?? []).map((tool) => [tool, true])),
        helperPlaces: Object.fromEntries(helperPlaces),
        helpers: helpers.map(({ name }) => seededPersonId(school.key, name)),
        place: school.rules,
      },
      timeZone: school.timeZone,
    })
    .onConflictDoNothing();

  return id;
}

async function writeLogins(schoolId: string, { families = [], key, staff }: SeededSchool) {
  const adults = [...staff, ...families].flatMap(({ email, name }) =>
    email ? [{ email, name }] : [],
  );

  const users = await db.query.users.findMany({
    columns: { email: true, id: true },
    where: { email: { in: adults.map(({ email }) => email) } },
  });

  const userIds = new Map(users.map(({ email, id }) => [email, id]));

  const logins = adults.flatMap(({ email, name }) => {
    const userId = userIds.get(email);
    return userId ? [{ personId: seededPersonId(key, name), schoolId, userId }] : [];
  });

  if (logins.length > 0) {
    await db.insert(tables.schoolLogins).values(logins).onConflictDoNothing();
  }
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
    await seedContract({
      contract,
      ids: {
        contractId: seededId(key, "contract"),
        organizationId: id,
        subscriptionId: seededId(key, "subscription"),
      },
      product: "schools",
      timeZone: seeded.timeZone,
    });
  }

  const opened = openYear({
    changes: seeded.rules,
    code: seeded.place,
    dates: seeded.dates,
    year: seeded.year,
  });

  if (!opened.ok) {
    throw new Error(`${seeded.name}'s year doesn't open: ${opened.issues.join(", ")}`);
  }

  const seededOn = getIsoDay({ now: new Date(), timeZone: seeded.timeZone });
  const off = new Set(opened.rules.holidays.map(({ date }) => date));

  // It's a school day the day it's seeded, whichever that is, and no school gives class on the holidays after.
  const days = (seeded.makeUpDays ?? [])
    .filter((date) => date === seededOn || !off.has(date))
    .map((date) => ({ date, kind: "make-up" as const }));

  const rules = { ...opened.rules, days };

  await workInSchool(id, async ({ db: client, school }) => {
    const students = classes.flatMap(({ students: names }) => names);

    const names = [
      ...students,
      ...staff.map(({ name }) => name),
      ...families.map(({ name }) => name),
    ];

    if (names.length > 0) {
      await client
        .insert(tables.schoolPeople)
        .values(names.map((name) => toPerson(key, name)))
        .onConflictDoNothing();
    }

    if (classes.length > 0) {
      const yearId = seededId(key, "year");

      await client
        .insert(tables.schoolYears)
        .values({
          endsOn: new Date(rules.ends),
          id: yearId,
          name: nameYear(rules),
          rules: await followPlaceCurricula(client, rules),
          startsOn: new Date(rules.starts),
          state: "open",
        })
        .onConflictDoNothing();

      await client
        .insert(tables.schoolClasses)
        .values(
          classes.map(({ grade, name, room }) => ({
            gradeKeys: [grade],
            id: seededClassId(key, name),
            name,
            ...(room && { room: { has: [...room] } }),
            yearId,
          })),
        )
        .onConflictDoNothing();

      const taught = classes.flatMap(({ hours, name, subjects }) =>
        subjects.map((subject) => ({
          classId: seededClassId(key, name),
          id: seededSubjectId(key, { name, subject }),
          meets: hours?.[subject] ? [...hours[subject]] : [],
          subjectKey: subject,
        })),
      );

      if (taught.length > 0) {
        await client.insert(tables.classSubjects).values(taught).onConflictDoNothing();
      }

      const enrolled = classes.flatMap(({ grade, name, students: inClass }) =>
        sortByNumber(inClass, seeded).map((student, index) => ({
          classId: seededClassId(key, name),
          gradeKey: grade,
          id: seededEnrollmentId(key, student),
          number: index + 1,
          personId: seededPersonId(key, student),
          startsOn: new Date(rules.starts),
        })),
      );

      if (enrolled.length > 0) {
        await client.insert(tables.enrollments).values(enrolled).onConflictDoNothing();
      }
    }

    const roles = [...staff, ...families].flatMap((adult) =>
      adult.role ? [toRole(key, adult)] : [],
    );

    if (roles.length > 0) {
      await client.insert(tables.schoolRoles).values(roles).onConflictDoNothing();
    }

    if (school.keepsRecords) {
      const guardians = families.flatMap(({ children, name, relation }) =>
        children.map((child) => ({
          adultId: seededPersonId(key, name),
          childId: seededPersonId(key, child.name),
          getsMessages: child.maySee,
          mayPickUp: child.maySee,
          maySee: child.maySee,
          relation,
        })),
      );

      if (guardians.length > 0) {
        await client.insert(tables.guardians).values(guardians).onConflictDoNothing();
      }

      const reached = [...families, ...staff.filter(({ phone }) => phone)];

      const contacts = reached.flatMap(({ email, name, phone }) =>
        [
          email && { address: email, channel: "email" as const },
          phone && { address: phone, channel: "text" as const },
        ].flatMap((contact) =>
          contact ? [{ ...contact, personId: seededPersonId(key, name) }] : [],
        ),
      );

      if (contacts.length > 0) {
        await client.insert(tables.contacts).values(contacts).onConflictDoNothing();
      }
    }

    const today = getIsoDay({ now: new Date(), timeZone: school.timeZone });

    for (const life of seeded.life ?? []) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await writeClassLife({
        classes,
        db: client,
        key,
        life,
        rules,
        timeZone: school.timeZone,
        today,
      });
    }
  });

  await writeLogins(id, seeded);
  return id;
}
