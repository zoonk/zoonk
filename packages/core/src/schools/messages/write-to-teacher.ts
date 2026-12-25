import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, keepYearNow, openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { getFullName, getInitials } from "../day/shown-name";
import { startSendingMessages } from "../due/start-due-work";
import { type Localized, localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { liveRole } from "../roles/role-rules";
import { MAX_WORDS } from "./message-asks";
import { pickLanguage } from "./read-message";
import { writeMessage } from "./write-message";

const aboutChild = z.strictObject({ personId: uuidSchema() });
const target = ({ personId }: { personId: string }) => ({ person: personId });

/** "Mathematics, Science", in every language that has them all. */
function joinNames(names: readonly Localized[]): Localized | null {
  const [first] = names;

  return first
    ? Object.fromEntries(
        Object.keys(first)
          .filter((language) => names.every((name) => name[language]))
          .map((language) => [
            language,
            [...new Set(names.map((name) => name[language]))].join(", "),
          ]),
      )
    : null;
}

/** Who teaches this child today, the class's own teacher first. */
async function listTheirTeachers({
  db,
  now,
  personId,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  personId: string;
  school: SchoolFacts;
}) {
  const places = await db.query.enrollments.findMany({
    where: { AND: [openOn({ now, schools: [school] })], personId },
    with: { schoolClass: { with: { year: { columns: { rules: true } } } } },
  });

  const enrollments = keepYearNow(places, getSchoolDay({ now, timeZone: school.timeZone }));

  const classIds = enrollments.map(({ classId }) => classId);

  const roles = await db.query.schoolRoles.findMany({
    orderBy: { startsAt: "asc" },
    where: {
      AND: [
        liveRole(now),
        {
          OR: [
            { classId: { in: [...classIds] } },
            { classSubject: { classId: { in: [...classIds] } } },
          ],
        },
      ],
      role: "teacher",
    },
    with: { classSubject: { columns: { subjectKey: true } }, person: true },
  });

  const subjects = enrollments.flatMap(
    ({ schoolClass }) => yearRulesSchema.parse(schoolClass.year.rules).subjects,
  );

  const nameOf = (key: string | undefined) =>
    subjects.find((subject) => subject.key === key)?.name ?? null;

  const ordered = roles.toSorted(
    (a, b) => Number(a.classSubject !== null) - Number(b.classSubject !== null),
  );

  return [...Map.groupBy(ordered, ({ person }) => person.id).values()].flatMap((theirs) => {
    const [first] = theirs;

    const names = theirs
      .map(({ classSubject }) => nameOf(classSubject?.subjectKey))
      .filter((name) => name !== null);

    return first
      ? [
          {
            id: first.person.id,
            initials: getInitials(first.person),
            name: getFullName(first.person),
            subject: first.classSubject ? joinNames(names) : null,
          },
        ]
      : [];
  });
}

/** Whom a family can write to about their child. No phone of theirs is ever shown. */
export const seeTeachers = defineSchoolRead({
  area: "messages",
  audiences: ["family"],
  input: aboutChild,
  isOnPhone: true,
  name: "seeTeachers",
  output: z.array(
    z.object({
      id: z.string(),
      initials: z.string(),
      name: z.string(),
      /** All they teach this child. Null for whoever has the whole class. */
      subject: localizedSchema.nullable(),
    }),
  ),
  run: ({ db, now, school }, { personId }) => listTheirTeachers({ db, now, personId, school }),
  target,
});

/** A family's own message to one of their child's teachers, in their own language. */
export const writeToTeacher = defineSchoolChange({
  area: "messages",
  audiences: ["family"],
  input: aboutChild.extend({
    teacherId: uuidSchema(),
    words: z.string().trim().min(1).max(MAX_WORDS),
  }),
  isOnPhone: true,
  name: "writeToTeacher",
  output: z.object({ deliveryId: z.string() }),
  run: async ({ actor, db, now, school }, { personId, teacherId, words }) => {
    const teachers = await listTheirTeachers({ db, now, personId, school });

    if (!teachers.some(({ id }) => id === teacherId)) {
      return refuse("notTheirTeacher");
    }

    const me = foundRow(
      await db.query.schoolPeople.findFirst({
        where: { id: actor.personId },
        with: { contacts: { columns: { language: true } } },
      }),
    );

    const messageId = await writeMessage({
      db,
      dueAt: now,
      isToStaff: true,
      message: {
        aboutId: personId,
        asks: null,
        fromFamily: true,
        language: pickLanguage({ contacts: me.contacts, person: me, school }),
        senderId: actor.personId,
        words,
      },
      recipients: [{ childIds: [personId], personId: teacherId }],
      school,
    });

    const copy = foundRow(await db.query.messageDeliveries.findFirst({ where: { messageId } }));

    return { after: { written: true }, before: null, output: { deliveryId: copy.id } };
  },
  starts: () => startSendingMessages(),
  target,
});
