import "server-only";
import { type Grant } from "./grants";
import { type SchoolsDb } from "./in-schools";
import { openOn } from "./school-day";
import { type SchoolFacts } from "./school-facts";

/** Everything one person's grants add up to, for one area. */
type Scope = {
  classIds: string[];
  now: Date;
  /** The students they may see one by one: their own children, themselves, or one they help. */
  personIds: string[];
  schoolIds: string[];
  schools: readonly SchoolFacts[];
  subjects: { classId: string; classSubjectId: string }[];
  /** A student's own enrollments, or a child's: they see what's the whole class's, never another student's. */
  own: { classId: string; id: string }[];
};

function toScope({
  grants,
  now,
  schools,
}: {
  grants: readonly Grant[];
  now: Date;
  schools: readonly SchoolFacts[];
}): Scope {
  const staff = grants.flatMap((grant) => (grant.audience === "staff" ? [grant.reach] : []));

  return {
    classIds: staff.flatMap((reach) => (reach.kind === "class" ? [reach.classId] : [])),
    now,
    own: grants.flatMap((grant) => (grant.audience === "staff" ? [] : grant.enrollments)),
    personIds: [
      ...staff.flatMap((reach) => (reach.kind === "student" ? [reach.studentId] : [])),
      ...grants.flatMap((grant) => {
        if (grant.audience === "family") {
          return [grant.childId];
        }

        return grant.audience === "student" ? [grant.personId] : [];
      }),
    ],
    schoolIds: staff.flatMap((reach) => (reach.kind === "school" ? reach.schoolIds : [])),
    schools,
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
  | "enrollment"
  | "guardian"
  | "mark"
  | "markColumn"
  | "mastery"
  | "messageDelivery"
  | "personNote"
  | "schoolClass"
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
  attendanceRoll: (scope) => byClass(scope),
  classSession: (scope) => [
    ...bySubject(scope, (where) => ("classId" in where ? { classSubject: where } : where)),
    { classSubject: { classId: { in: ownClassIds(scope) } } },
  ],
  classSubject: (scope) => [...byClass(scope), { classId: { in: ownClassIds(scope) } }],
  concern: byPerson,
  contact: byPerson,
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
  messageDelivery: byPerson,
  personNote: byPerson,
  schoolClass: (scope) => [...byClass(scope, "id"), { id: { in: ownClassIds(scope) } }],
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
  db,
  grants,
  now,
  schools,
}: {
  db: SchoolsDb;
  grants: readonly Grant[];
  now: Date;
  schools: readonly SchoolFacts[];
}): SchoolReach {
  const scope = toScope({ grants, now, schools });

  const tables = Object.entries(FILTERS).map(([table, filter]) => [
    table,
    within(tableOf(db, table), { OR: filter(scope) }),
  ]);

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The same methods, with one more condition.
  return Object.fromEntries(tables) as SchoolReach;
}
