import { randomUUID } from "node:crypto";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { type SchoolsDb } from "../access/in-schools";
import { recordSecondStep } from "../access/second-step";
import {
  seededClassId,
  seededEnrollmentId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "../seed/seeded-ids";
import { type SeededAdult, type SeededSchool, writeSchool } from "../seed/write-school";
import { makeDeliveryLink } from "../sessions/delivery-link";
import { SCHOOL_SESSION_HEADER } from "../sessions/school-session-token";
import { askFamily } from "./ask-family";
import { planClass } from "./planned-class";
import { type SchoolSessionInput, addSchoolSession } from "./school-session";
import { type GivenPlace, giveSchoolLesson, writeSchoolCourse } from "./seeded-lesson";
import {
  type Account,
  type Identity,
  addSession,
  asSomeone,
  signInToSchool,
  signInWithSchoolSession,
  signOutOfSchool,
} from "./sign-in";
import { withinSchool } from "./within-school";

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
const BEN = CLASSES[0].students[1];
const NOAH = CLASSES[1].students[0];

/** Something for every child, so nobody's answer is empty and one that holds somebody else's is noticed. */
export const LIFE_FOR_EVERY_CHILD = [
  { alert: { kind: "medicine", name: AVA, words: "Inhaler" }, className: "6A", subject: "science" },
  { alert: { kind: "medicine", name: BEN, words: "Inhaler" }, className: "6A", subject: "math" },
  { alert: { kind: "medicine", name: NOAH, words: "Inhaler" }, className: "7B", subject: "math" },
] as const satisfies SeededSchool["life"];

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

/** People with no account: a child, a mother on a phone she proved, and whoever holds a message's link, who has no session at all. */
type WithoutAccount = "linkHolder" | "motherByPhone" | "student";

export type Persona = WithoutAccount | keyof typeof FAMILIES | keyof typeof STAFF | "townOffice";

export const PERSONAS: readonly Persona[] = [
  "coordinator",
  "counselor",
  "father",
  "finance",
  "former",
  "helper",
  "homeroom",
  "linkHolder",
  "mathTeacher",
  "mother",
  "motherByPhone",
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
  /** An item of a curriculum the school brought itself. */
  ownItemId: string;
  /** A lesson from a file one of its teachers brought. */
  ownLessonId: string;
  personId: string;
  schoolId: string;
  /** A class of its math that somebody planned. */
  sessionId: string;
  yearId: string;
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
    ownItemId: seededId(key, "own item"),
    ownLessonId: seededId(key, "own lesson"),
    personId: seededPersonId(key, student),
    schoolId: seededId(key, "school"),
    sessionId: seededId(key, "planned", className),
    yearId: seededId(key, "year"),
  };
}

function toOther(key: string, name: readonly [string, string]) {
  return { ids: [seededPersonId(key, name), seededEnrollmentId(key, name)], name };
}

function isWithoutAccount(persona: Persona): persona is WithoutAccount {
  return persona === "linkHolder" || persona === "motherByPhone" || persona === "student";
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

/** Every school of the world has its class and child, whose teacher gave the same lesson. */
async function givePlaces(keys: Record<"home" | "practice" | "sibling" | "stranger", string>) {
  const course = await writeSchoolCourse();

  const giveIn = async (place: ReturnType<typeof toPlace>): Promise<WorldPlace> => {
    await planClass(place);
    return { ...place, given: await giveSchoolLesson(place, course) };
  };

  const placeOf = (key: string) => giveIn(toPlace({ className: "6A", key, student: AVA }));

  const [home, homeElsewhere, practice, sibling, stranger] = await Promise.all([
    placeOf(keys.home),
    giveIn(toPlace({ className: "7B", key: keys.home, student: NOAH })),
    placeOf(keys.practice),
    placeOf(keys.sibling),
    placeOf(keys.stranger),
  ]);

  return { course, home, homeElsewhere, practice, sibling, stranger };
}

/**
 * Two schools of one town, a stranger's school and a practice space, with one person of every kind at the
 * first. `teacherAndParent` teaches 6A's math there and is a parent at the stranger's.
 */
export async function makeSchoolWorld({ life }: Pick<SeededSchool, "life"> = {}) {
  const run = randomUUID();

  const keys = {
    home: `${run}-home`,
    practice: `${run}-practice`,
    sibling: `${run}-sibling`,
    stranger: `${run}-stranger`,
    town: `${run}-town`,
  };

  const accounts = await addAccounts([
    ...PERSONAS.filter((persona) => !isWithoutAccount(persona)),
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

  // The town is there, so the schools that name it can come together.
  await Promise.all([
    writeSchool({
      ...shared,
      confirmed: true,
      families: Object.entries(FAMILIES).map(([persona, family]) => ({
        ...family,
        email: persona === "mother" ? accounts.mother.email : accounts.father.email,
      })),
      key: keys.home,
      life,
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
    }),
    writeSchool({
      ...shared,
      confirmed: true,
      key: keys.sibling,
      name: "Hilltop Middle School",
      parentKey: keys.town,
      staff: [...withoutEmail, STAFF.principal],
    }),
    writeSchool({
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
    }),
    writeSchool({
      ...shared,
      confirmed: false,
      contract: null,
      key: keys.practice,
      name: "Someone's practice space",
      staff: [{ ...STAFF.principal, email: accounts.practicePrincipal.email }],
    }),
  ]);

  const { course, home, homeElsewhere, practice, sibling, stranger } = await givePlaces(keys);

  const motherId = seededPersonId(keys.home, FAMILIES.mother.name);

  const deliveryId = await askFamily(home, motherId);

  const withSession: Record<Exclude<WithoutAccount, "linkHolder">, SchoolSessionInput> = {
    motherByPhone: { kind: "family", personId: motherId, schoolId: home.schoolId },
    student: { personId: home.personId, schoolId: home.schoolId },
  };

  const identified = new Map<Persona, Promise<Identity>>();

  async function identify(persona: Persona): Promise<Identity> {
    if (persona === "linkHolder") {
      return { account: null, request: new Headers(), sessionId: null };
    }

    if (isWithoutAccount(persona)) {
      const token = await addSchoolSession(withSession[persona]);
      const request = new Headers({ [SCHOOL_SESSION_HEADER]: token });
      return { account: null, request, sessionId: null };
    }

    const account = accounts[persona];
    const sessionId = await addSession(account);
    await recordSecondStep({ sessionId, userId: account.id });
    return { account, request: new Headers(), sessionId };
  }

  return {
    accounts,
    /** Runs as one of the first school's people, past their second step, beside anybody else. */
    as: async <T>(persona: Persona, act: () => Promise<T>): Promise<T> => {
      const identity = identified.get(persona) ?? identify(persona);
      identified.set(persona, identity);
      return asSomeone(await identity, act);
    },
    /** Runs as whoever opened the practice space, past their second step. */
    asPracticePrincipal: async <T>(act: () => Promise<T>): Promise<T> => {
      const account = accounts.practicePrincipal;
      const sessionId = await addSession(account);
      await recordSecondStep({ sessionId, userId: account.id });
      return asSomeone({ account, request: new Headers(), sessionId }, act);
    },
    course,
    /** The mother's copy of a message about the child, and the address she got it with. */
    deliveryId,
    home,
    /** Another class and another child of the same school. */
    homeElsewhere,
    link: makeDeliveryLink({ deliveryId, now: new Date(), schoolId: home.schoolId, way: 0 }),
    /** The first school's children besides the one everything is about. */
    others: { classmate: toOther(keys.home, BEN), elsewhere: toOther(keys.home, NOAH) },
    practice,
    sibling,
    /** Signs in as one of the first school's people. */
    signIn: async (persona: Persona): Promise<string> => {
      if (persona === "linkHolder") {
        signOutOfSchool();
        return "";
      }

      return isWithoutAccount(persona)
        ? signInWithSchoolSession(withSession[persona])
        : signInToSchool(accounts[persona]);
    },
    staffId: (persona: keyof typeof STAFF) => seededPersonId(keys.home, STAFF[persona].name),
    stranger,
    townId: seededId(keys.town, "school"),
    /** Reads or writes the first school's rows with no person behind it. */
    within: <T>(act: (db: SchoolsDb) => Promise<T>) => withinSchool(home.schoolId, act),
  };
}

export type SchoolWorld = Awaited<ReturnType<typeof makeSchoolWorld>>;
