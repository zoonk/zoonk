import "server-only";
import { DbNull } from "@zoonk/db";
import { MARKS_KINDS } from "../messages/message-asks";
import { ASKED, WROTE } from "../safety/ask-reasons";
import { type SchoolArea } from "./areas";
import { type Grant } from "./grants";
import { type SchoolsDb } from "./in-schools";
import { openOn } from "./school-day";
import { type SchoolFacts } from "./school-facts";

/** Everything one person's grants add up to, for one area. */
type Scope = {
  area: SchoolArea;
  classIds: string[];
  /** Students a member of the staff helps one by one. */
  helpedIds: string[];
  now: Date;
  /** The students they may see one by one: their own children, themselves, or one they help. */
  personIds: string[];
  recipients: Extract<Grant, { audience: "recipient" }>[];
  schoolIds: string[];
  schools: readonly SchoolFacts[];
  /** Who they are on the staff. */
  staffIds: string[];
  subjects: { classId: string; classSubjectId: string }[];
  /** A student's own enrollments, or a child's: they see what's the whole class's, never another student's. */
  own: { classId: string; id: string }[];
};

function toScope({
  area,
  grants,
  now,
  schools,
}: {
  area: SchoolArea;
  grants: readonly Grant[];
  now: Date;
  schools: readonly SchoolFacts[];
}): Scope {
  const staff = grants.flatMap((grant) => (grant.audience === "staff" ? [grant.reach] : []));

  const helpedIds = staff.flatMap((reach) => (reach.kind === "student" ? [reach.studentId] : []));

  return {
    area,
    classIds: staff.flatMap((reach) => (reach.kind === "class" ? [reach.classId] : [])),
    helpedIds,
    now,
    own: grants.flatMap((grant) => ("enrollments" in grant ? grant.enrollments : [])),
    personIds: [
      ...helpedIds,
      ...grants.flatMap((grant) => {
        if (grant.audience === "family") {
          return [grant.childId];
        }

        return grant.audience === "student" ? [grant.personId] : [];
      }),
    ],
    recipients: grants.filter((grant) => grant.audience === "recipient"),
    schoolIds: staff.flatMap((reach) => (reach.kind === "school" ? reach.schoolIds : [])),
    schools,
    staffIds: grants.flatMap((grant) => (grant.audience === "staff" ? [grant.personId] : [])),
    subjects: staff.flatMap((reach) =>
      reach.kind === "classSubject"
        ? [{ classId: reach.classId, classSubjectId: reach.classSubjectId }]
        : [],
    ),
  };
}

type Listed =
  | "absence"
  | "assignment"
  | "attendanceMark"
  | "attendanceRoll"
  | "classSession"
  | "classSubject"
  | "concern"
  | "contact"
  | "curriculumFramework"
  | "curriculumItem"
  | "enrollment"
  | "guardian"
  | "mark"
  | "markColumn"
  | "mastery"
  | "meetingSlot"
  | "messageDelivery"
  | "ownLesson"
  | "personNote"
  | "schoolClass"
  | "schoolMessage"
  | "schoolPerson"
  | "termResult"
  | "work"
  | "workAnswer";

type Where = Record<string, unknown>;

/** What a whole class shows anyone who teaches in it, by its id. */
function byClass({ classIds, schoolIds, subjects }: Scope, key = "classId"): Where[] {
  const ids = [...classIds, ...subjects.map(({ classId }) => classId)];
  return [{ schoolId: { in: schoolIds } }, { [key]: { in: ids } }];
}

/** What belongs to one subject, which a teacher of another in the same class doesn't see. */
function bySubject({ classIds, schoolIds, subjects }: Scope, path: (where: Where) => Where) {
  return [
    { schoolId: { in: schoolIds } },
    path({ classId: { in: classIds } }),
    path({ classSubjectId: { in: subjects.map(({ classSubjectId }) => classSubjectId) } }),
  ];
}

/** Students of a class today, and the ones named one by one. */
function people(scope: Scope): Where[] {
  const ids = [...scope.classIds, ...scope.subjects.map(({ classId }) => classId)];

  return [
    { schoolId: { in: scope.schoolIds } },
    { id: { in: scope.personIds } },
    { enrollments: { some: { AND: openOn(scope), classId: { in: ids } } } },
  ];
}

function byPerson(scope: Scope): Where[] {
  const [bySchool = {}, ...rest] = people(scope);
  return [bySchool, ...rest.map((where) => ({ person: where }))];
}

function ownClassIds({ own }: Scope): string[] {
  return own.map(({ classId }) => classId);
}

/** Everything but how a child is doing. Most messages ask nothing, and a missing kind isn't unequal to one in SQL. */
const WITHOUT_MARKS = {
  OR: [
    { asks: { equals: DbNull } },
    { NOT: MARKS_KINDS.map((kind) => ({ asks: { equals: kind, path: ["kind"] } })) },
  ],
};

/**
 * What a person got or wrote about a child they may hear about. For the staff, what the school itself said
 * about their students, and what they and a family wrote each other. Never another adult's or a colleague's.
 */
function byMessage(scope: Scope): Where[] {
  const [bySchool = {}, ...rest] = people({ ...scope, personIds: scope.helpedIds });

  const own = { in: scope.staffIds };

  // While its sender may still take it back, it's nobody else's.
  const isOut = {
    OR: [
      { message: { undoUntil: null } },
      { message: { undoUntil: { lte: scope.now } } },
      { message: { senderId: own } },
    ],
  };

  const isOwn = {
    OR: [{ message: { senderId: null } }, { message: { senderId: own } }, { personId: own }],
  };

  const theirs = [
    { AND: [bySchool, isOwn] },
    ...rest.map((where) => ({ AND: [{ message: { about: where } }, isOwn] })),
    { message: { aboutId: null, senderId: own } },
    ...scope.recipients.map(({ childIds, onlyDeliveryId, personId, seenIds }) => ({
      AND: [
        { OR: [{ personId }, { message: { senderId: personId } }] },
        {
          OR: [
            { childIds: { hasSome: seenIds } },
            { childIds: { hasSome: childIds }, message: WITHOUT_MARKS },
          ],
        },
      ],
      ...(onlyDeliveryId && { id: onlyDeliveryId }),
    })),
  ];

  return [{ AND: [isOut, { OR: theirs }] }];
}

const NOTE_AREAS: Partial<Record<SchoolArea, string>> = { health: "health", notes: "notes" };

/** A note is read in its own area. Any other area shows only what everyone with the child must know. */
function byNote(scope: Scope): Where[] {
  const area = NOTE_AREAS[scope.area];
  return byPerson(scope).map((where) => ({ AND: [where, area ? { area } : { isAlert: true }] }));
}

const same = (where: Where) => where;

const FILTERS: Record<Listed, (scope: Scope) => Where[]> = {
  absence: byPerson,
  assignment: (scope) => [
    ...bySubject(scope, same),
    {
      OR: [
        { enrollmentIds: { isEmpty: true } },
        { enrollmentIds: { hasSome: scope.own.map(({ id }) => id) } },
      ],
      classId: { in: ownClassIds(scope) },
    },
  ],
  attendanceMark: (scope) => [
    ...byClass(scope),
    { enrollment: { personId: { in: scope.personIds } } },
  ],
  // Holds the ids of everyone who was expected, so a family's list selects its own child's marks.
  attendanceRoll: (scope) => [...byClass(scope), { classId: { in: ownClassIds(scope) } }],
  classSession: (scope) => [
    ...bySubject(scope, (where) => ("classId" in where ? { classSubject: where } : where)),
    { classSubject: { classId: { in: ownClassIds(scope) } } },
  ],
  classSubject: (scope) => [...byClass(scope), { classId: { in: ownClassIds(scope) } }],
  // Who asked for someone is read by the people the school named, in a query of their own.
  // In a teacher's own list, only what the team left with them, about a student they still have.
  concern: (scope) => {
    if (scope.area !== "care" && scope.area !== "notes") {
      return [];
    }

    const own = scope.area === "notes" ? { ownerId: { in: scope.staffIds } } : {};

    return byPerson(scope).map((where) => ({
      AND: [where, { ...own, why: { notIn: [ASKED, WROTE] } }],
    }));
  },
  contact: byPerson,
  // A school's own curriculum. What's official is everyone's, and read from the shared library.
  curriculumFramework: ({ schools }) => [{ schoolId: { in: schools.map(({ id }) => id) } }],
  curriculumItem: ({ schools }) => [{ schoolId: { in: schools.map(({ id }) => id) } }],
  enrollment: (scope) => [...byClass(scope), { personId: { in: scope.personIds } }],
  guardian: (scope) => {
    const [bySchool = {}, ...rest] = people(scope);
    return [bySchool, ...rest.map((where) => ({ child: where }))];
  },
  mark: (scope) => [
    ...bySubject(scope, (where) => ({ column: where })),
    { enrollment: { personId: { in: scope.personIds } } },
  ],
  markColumn: (scope) => bySubject(scope, same),
  mastery: byPerson,
  // Free for anyone at the school to take, or their own. Who took another one is its teacher's.
  meetingSlot: ({ recipients, staffIds }) => [
    { teacherId: { in: staffIds } },
    { schoolId: { in: recipients.map(({ schoolId }) => schoolId) }, takenById: null },
    { takenById: { in: recipients.map(({ personId }) => personId) } },
  ],
  messageDelivery: byMessage,
  // Everyone who teaches there may use it, whichever class it was made for.
  ownLesson: ({ schools }) => [{ schoolId: { in: schools.map(({ id }) => id) } }],
  personNote: byNote,
  schoolClass: (scope) => [...byClass(scope, "id"), { id: { in: ownClassIds(scope) } }],
  // What they wrote themselves. Whom it reached is each copy's to say.
  schoolMessage: ({ staffIds }) => [{ senderId: { in: staffIds } }],
  schoolPerson: people,
  termResult: (scope) => [
    ...bySubject(scope, same),
    { enrollment: { personId: { in: scope.personIds } } },
  ],
  work: (scope) => [
    ...bySubject(scope, (where) => ({ assignment: where })),
    { personId: { in: scope.personIds } },
  ],
  workAnswer: (scope) => [
    ...bySubject(scope, (where) => ({ work: { assignment: where } })),
    { personId: { in: scope.personIds } },
  ],
};

type ListMethod = "aggregate" | "count" | "findFirst" | "findMany" | "groupBy";
type Args = { where?: Where };

function within(delegate: object, filter: Where) {
  const run =
    (method: ListMethod) =>
    (args: Args = {}) => {
      const call: unknown = Reflect.get(delegate, method);

      if (typeof call !== "function") {
        throw new TypeError(`This table has no ${method}`);
      }

      const where = args.where ? { AND: [filter, args.where] } : filter;
      const result: unknown = Reflect.apply(call, delegate, [{ ...args, where }]);
      return result;
    };

  return {
    aggregate: run("aggregate"),
    count: run("count"),
    findFirst: run("findFirst"),
    findMany: run("findMany"),
    groupBy: run("groupBy"),
  };
}

function tableOf(db: SchoolsDb, name: string): object {
  const table: unknown = Reflect.get(db, name);

  if (typeof table !== "object" || table === null) {
    throw new TypeError(`There's no table ${name}`);
  }

  return table;
}

/**
 * The tables a list may read, already cut to what this person reaches: before paging, counting or
 * searching. A list gets this and no database, so it can't be made without it.
 */
export type SchoolReach = { [Table in Listed]: Pick<SchoolsDb[Table], ListMethod> };

export function getReach({
  area,
  db,
  grants,
  now,
  schools,
}: {
  area: SchoolArea;
  db: SchoolsDb;
  grants: readonly Grant[];
  now: Date;
  schools: readonly SchoolFacts[];
}): SchoolReach {
  const scope = toScope({ area, grants, now, schools });

  const tables = Object.entries(FILTERS).map(([table, filter]) => [
    table,
    within(tableOf(db, table), { OR: filter(scope) }),
  ]);

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The same methods, with one more condition.
  return Object.fromEntries(tables) as SchoolReach;
}
