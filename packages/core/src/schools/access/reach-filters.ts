import "server-only";
import { type Filter, jsonAt, sql } from "@zoonk/db";
import { MARKS_KINDS } from "../messages/message-asks";
import { satElsewhere } from "../rounds/sat-elsewhere";
import { ASKED, WROTE } from "../safety/ask-reasons";
import { type SchoolArea } from "./areas";
import { type Grant, isOfSchool } from "./grants";
import { openOn } from "./school-day";
import { type SchoolFacts } from "./school-facts";

/** Everything one person's grants add up to, for one area. */
type Scope = {
  area: SchoolArea;
  classIds: string[];
  /** Subjects of those classes that name another teacher. */
  exceptIds: string[];
  /** Students a member of the staff helps one by one. */
  helpedIds: string[];
  now: Date;
  /** The students they may see one by one: their own children, themselves, or one they help. */
  personIds: string[];
  recipients: Extract<Grant, { audience: "recipient" }>[];
  /** The ones where they have the whole school. */
  schoolIds: string[];
  /** The ones where anything gives them this area, for what's shown to everybody who has it there. */
  schools: readonly SchoolFacts[];
  /** Who they are on the staff. */
  staffIds: string[];
  /** Who is signed in as a student. */
  studentIds: string[];
  subjects: { classId: string; classSubjectId: string }[];
  /** A student's own enrollments, or a child's: they see what's the whole class's, never another student's. */
  own: { classId: string; gradeKey: string; id: string; personId: string }[];
};

export function toScope({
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
    exceptIds: staff.flatMap((reach) => (reach.kind === "class" ? reach.exceptIds : [])),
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
    schools: schools.filter(({ id }) => grants.some((grant) => isOfSchool(grant, id))),
    staffIds: grants.flatMap((grant) => (grant.audience === "staff" ? [grant.personId] : [])),
    studentIds: grants.flatMap((grant) => (grant.audience === "student" ? [grant.personId] : [])),
    subjects: staff.flatMap((reach) =>
      reach.kind === "classSubject"
        ? [{ classId: reach.classId, classSubjectId: reach.classSubjectId }]
        : [],
    ),
  };
}

/** The tables a list may read. */
export type Listed =
  | "absences"
  | "assignments"
  | "attendanceMarks"
  | "attendanceRolls"
  | "certificates"
  | "classSessions"
  | "classSubjects"
  | "concerns"
  | "contacts"
  | "curriculumFrameworks"
  | "curriculumItems"
  | "enrollments"
  | "guardians"
  | "markColumns"
  | "marks"
  | "masteries"
  | "meetingSlots"
  | "messageDeliveries"
  | "ownLessons"
  | "resultTallies"
  | "roundTests"
  | "schoolClasses"
  | "schoolMessages"
  | "schoolPeople"
  | "termResults"
  | "testRounds"
  | "trainingLessons"
  | "workAnswers"
  | "works";

type OneOf = { in: string[] };

/** Rows that hold any of these ids in a list of theirs. None do when there are no ids. */
function holdsAny(ids: string[]): { arrayOverlaps: string[] } | { in: never[] } {
  return ids.length > 0 ? { arrayOverlaps: ids } : { in: [] };
}

function taughtClassIds({ classIds, subjects }: Scope): string[] {
  return [...classIds, ...subjects.map(({ classId }) => classId)];
}

/** What a whole class shows anyone who teaches in it, by its id. */
function byClass(scope: Scope): ({ classId: OneOf } | { schoolId: OneOf })[] {
  return [{ schoolId: { in: scope.schoolIds } }, { classId: { in: taughtClassIds(scope) } }];
}

type OfClass = {
  /** What's about no subject is everybody's who teaches the class. */
  OR: [{ classSubjectId: { isNull: true } }, { classSubjectId: { notIn: string[] } }];
  classId: OneOf;
};

/** What belongs to one subject, which a teacher of another in the same class doesn't see. */
function bySubject<Where>(
  { classIds, exceptIds, schoolIds, subjects }: Scope,
  path: (where: OfClass | { classSubjectId: OneOf }) => Where,
): (Where | { schoolId: OneOf })[] {
  return [
    { schoolId: { in: schoolIds } },
    path({
      OR: [{ classSubjectId: { isNull: true } }, { classSubjectId: { notIn: exceptIds } }],
      classId: { in: classIds },
    }),
    path({ classSubjectId: { in: subjects.map(({ classSubjectId }) => classSubjectId) } }),
  ];
}

type People = [{ schoolId: OneOf }, Filter<"schoolPeople">, Filter<"schoolPeople">];

/** Students of a class today, and the ones named one by one. */
function people(scope: Scope): People {
  return [
    { schoolId: { in: scope.schoolIds } },
    { id: { in: scope.personIds } },
    { enrollments: { AND: [openOn(scope)], classId: { in: taughtClassIds(scope) } } },
  ];
}

function byPerson(scope: Scope): ({ person: Filter<"schoolPeople"> } | { schoolId: OneOf })[] {
  const [bySchool, ...rest] = people(scope);
  return [bySchool, ...rest.map((where) => ({ person: where }))];
}

function ownClassIds({ own }: Scope): string[] {
  return own.map(({ classId }) => classId);
}

/**
 * What a class was given that's one student's too: everyone's, or theirs by name or by grade. A test many classes
 * take is asked once, so whoever sat it in the class they came from isn't asked again.
 */
function givenTo({ classId, gradeKey, id, personId }: Scope["own"][number]): Filter<"assignments"> {
  return {
    AND: [
      { OR: [{ enrollmentIds: { eq: [] } }, { enrollmentIds: holdsAny([id]) }] },
      { OR: [{ gradeKey: { isNull: true } }, { gradeKey }] },
      {
        OR: [
          { roundTestId: { isNull: true } },
          { RAW: (row) => sql`NOT ${satElsewhere({ asked: row, personId })}` },
        ],
      },
    ],
    classId,
  };
}

/** The days somebody was in a class they left since. Nothing of it from after. */
function wasThere({ own, studentIds }: Scope): Filter<"classSessions">[] {
  return own.length > 0 && studentIds.length > 0
    ? [
        {
          RAW: ({ classSubjectId, day }) => sql`EXISTS (
            SELECT 1 FROM enrollments place JOIN class_subjects subject ON subject.class_id = place.class_id
            WHERE subject.id = ${classSubjectId} AND place.person_id = ANY(${sql.param(studentIds)}::uuid[])
              AND ${day} >= place.starts_on AND (place.ends_on IS NULL OR ${day} <= place.ends_on))`,
        },
      ]
    : [];
}

/** Everything but how a child is doing. Most messages ask nothing, and a missing kind isn't unequal to one in SQL. */
const WITHOUT_MARKS = {
  OR: [
    { asks: { isNull: true } },
    {
      NOT: {
        OR: MARKS_KINDS.map((kind) => ({ RAW: (row) => jsonAt(row.asks, ["kind"]).eq(kind) })),
      },
    },
  ],
} satisfies Filter<"schoolMessages">;

/**
 * What a person got or wrote about a child they may hear about. For the staff, what the school itself said
 * about their students, and what they and a family wrote each other. Never another adult's or a colleague's.
 */
function byMessage(scope: Scope): Filter<"messageDeliveries">[] {
  const [bySchool, ...rest] = people({ ...scope, personIds: scope.helpedIds });

  const own = { in: scope.staffIds };

  // While its sender may still take it back, it's nobody else's.
  const isOut = {
    OR: [{ undoUntil: { isNull: true } }, { undoUntil: { lte: scope.now } }, { senderId: own }],
  } satisfies Filter<"schoolMessages">;

  const isOwn = {
    OR: [
      { message: { OR: [{ senderId: { isNull: true } }, { senderId: own }] } },
      { personId: own },
    ],
  } satisfies Filter<"messageDeliveries">;

  const isAboutTheirs = {
    OR: [bySchool, { about: { OR: rest } }, { aboutId: { isNull: true }, senderId: own }],
  } satisfies Filter<"schoolMessages">;

  return [
    { ...isOwn, message: { AND: [isOut, isAboutTheirs] } },
    ...scope.recipients
      .filter(({ childIds }) => childIds.length > 0)
      .map(({ childIds, onlyDeliveryId, personId, seenIds }) => ({
        AND: [
          { OR: [{ personId }, { message: { senderId: personId } }] },
          {
            OR: [
              { childIds: holdsAny(seenIds) },
              { childIds: holdsAny(childIds), message: WITHOUT_MARKS },
            ],
          },
        ],
        message: isOut,
        ...(onlyDeliveryId && { id: onlyDeliveryId }),
      })),
  ];
}

/** What each area lets a person see of each table: any of these. */
export const REACH_FILTERS: { [Name in Listed]: (scope: Scope) => Filter<Name>[] } = {
  absences: byPerson,
  assignments: (scope) => [...bySubject(scope, (where) => where), ...scope.own.map(givenTo)],
  attendanceMarks: (scope) => [
    ...byClass(scope),
    { enrollment: { personId: { in: scope.personIds } } },
  ],
  // Holds the ids of everyone who was expected, so a family's list selects its own child's marks.
  attendanceRolls: (scope) => [...byClass(scope), { classId: { in: ownClassIds(scope) } }],
  certificates: ({ schoolIds }) => [{ issuerId: { in: schoolIds } }],
  classSessions: (scope) => [
    ...bySubject(scope, (where) =>
      "classId" in where
        ? { classSubject: { classId: where.classId, id: { notIn: scope.exceptIds } } }
        : where,
    ),
    { classSubject: { classId: { in: ownClassIds(scope) } } },
    ...wasThere(scope),
  ],
  // Anyone who teaches in a class reads what it has and who teaches each. What's planned in one is its teacher's.
  classSubjects: (scope) => [
    ...(scope.area === "teaching"
      ? bySubject(scope, (where) =>
          "classId" in where
            ? { classId: where.classId, id: { notIn: scope.exceptIds } }
            : { id: where.classSubjectId },
        )
      : byClass(scope)),
    { classId: { in: ownClassIds(scope) } },
  ],
  // Who asked for someone is read by the people the school named, in a query of their own.
  // In a teacher's own list, only what the team left with them, about a student they still have.
  concerns: (scope) => {
    if (scope.area !== "care" && scope.area !== "notes") {
      return [{ id: { in: [] } }];
    }

    const own = scope.area === "notes" ? { ownerId: { in: scope.staffIds } } : {};

    return byPerson(scope).map((where) => ({
      AND: [where, { ...own, why: { notIn: [ASKED, WROTE] } }],
    }));
  },
  contacts: byPerson,
  // A school's own curriculum. What's official is everyone's, and read from the shared library.
  curriculumFrameworks: ({ schools }) => [{ schoolId: { in: schools.map(({ id }) => id) } }],
  curriculumItems: ({ schools }) => [{ schoolId: { in: schools.map(({ id }) => id) } }],
  enrollments: (scope) => [...byClass(scope), { personId: { in: scope.personIds } }],
  guardians: (scope) => {
    const [bySchool, ...rest] = people(scope);
    return [bySchool, ...rest.map((where) => ({ child: where }))];
  },
  markColumns: (scope) => bySubject(scope, (where) => where),
  marks: (scope) => [
    ...bySubject(scope, (where) => ({ column: where })),
    { enrollment: { personId: { in: scope.personIds } } },
  ],
  masteries: byPerson,
  // Free for anyone at the school to take, or their own. Who took another one is its teacher's.
  meetingSlots: ({ recipients, staffIds }) => [
    { teacherId: { in: staffIds } },
    { schoolId: { in: recipients.map(({ schoolId }) => schoolId) }, takenById: { isNull: true } },
    { takenById: { in: recipients.map(({ personId }) => personId) } },
  ],
  messageDeliveries: byMessage,
  // Everyone who teaches there may use it, whichever class it was made for.
  ownLessons: ({ schools }) => [{ schoolId: { in: schools.map(({ id }) => id) } }],
  // Counts of a whole school, which nobody has for a class alone.
  resultTallies: ({ schoolIds }) => [{ schoolId: { in: schoolIds } }],
  roundTests: ({ schoolIds }) => [{ schoolId: { in: schoolIds } }],
  schoolClasses: (scope) => [
    { schoolId: { in: scope.schoolIds } },
    { id: { in: taughtClassIds(scope) } },
    { id: { in: ownClassIds(scope) } },
  ],
  // What they wrote themselves. Whom it reached is each copy's to say.
  schoolMessages: ({ staffIds }) => [{ senderId: { in: staffIds } }],
  schoolPeople: people,
  termResults: (scope) => [
    ...bySubject(scope, (where) => where),
    { enrollment: { personId: { in: scope.personIds } } },
  ],
  testRounds: ({ schoolIds }) => [{ schoolId: { in: schoolIds } }],
  // What someone answered is in `place`, sealed: a list never selects it.
  trainingLessons: ({ schoolIds }) => [{ schoolId: { in: schoolIds } }],
  workAnswers: (scope) => [
    ...bySubject(scope, (where) => ({ work: { assignment: where } })),
    { personId: { in: scope.personIds } },
  ],
  works: (scope) => [
    ...bySubject(scope, (where) => ({ assignment: where })),
    { personId: { in: scope.personIds } },
  ],
};
