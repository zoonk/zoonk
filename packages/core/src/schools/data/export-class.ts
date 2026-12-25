import { foundRow } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { openOn } from "../access/school-day";
import { unseal } from "../access/seal";
import { getTaken } from "../attendance/roll-slots";
import { readClassDays } from "../day/read-class";
import { readTheirSubjects } from "../day/their-subjects";
import { type DiaryDocument } from "../diary/diary-schema";
import { readDiary } from "../diary/read-diary";
import { WHOLE_YEAR } from "../diary/whole-year";
import { toFullName } from "../keys/key-students";
import { numbersSchema } from "../people/person-fields";
import { readName } from "../places/read-name";
import { yearRulesSchema } from "../places/year-schema";

const lineSchema = z.object({
  cells: z.array(z.string()),
  missed: z.int(),
  name: z.string(),
  number: z.int().nullable(),
});

/** Every month of these documents as one table: a line for each student and a column for each time. */
function toGrid({ documents, isByLesson }: { documents: DiaryDocument[]; isByLesson: boolean }) {
  const months = documents.flatMap(({ classSubjectIds: [classSubjectId = null], months: own }) =>
    own.map((month) => ({ ...month, classSubjectId: isByLesson ? classSubjectId : null })),
  );

  const times = months
    .flatMap(({ classSubjectId, rows, times: own }) =>
      own.map(({ day, nth }, index) => ({
        classSubjectId,
        codeOf: new Map(rows.map(({ cells, enrollmentId }) => [enrollmentId, cells[index] ?? ""])),
        day,
        nth,
      })),
    )
    .toSorted((a, b) => a.day.localeCompare(b.day));

  const lines = Map.groupBy(
    months.flatMap(({ rows }) => rows),
    ({ enrollmentId }) => enrollmentId,
  );

  return {
    students: [...lines].map(([enrollmentId, [first, ...others]]): z.output<typeof lineSchema> => ({
      cells: times.map(({ codeOf }) => codeOf.get(enrollmentId) ?? ""),
      missed: [first, ...others].reduce((sum, row) => sum + (row?.missed ?? 0), 0),
      name: first?.name ?? "",
      number: first?.number ?? null,
    })),
    times: times.map(({ codeOf: _codeOf, ...time }) => time),
  };
}

/** A class's attendance as its record on paper has it, in one table. Taking it is in the history. */
export const exportAttendance = defineSchoolChange({
  area: "exports",
  input: z.strictObject({
    classId: uuidSchema(),
    /** One subject's, where each lesson has its own. */
    classSubjectId: uuidSchema().nullable(),
    /** A term's key, or `year` for all of them so far. */
    term: z.string(),
  }),
  name: "exportAttendance",
  output: z.object({
    students: z.array(lineSchema),
    times: z.array(
      z.object({
        /** Null where one attendance is for every subject. */
        classSubjectId: z.string().nullable(),
        day: z.iso.date(),
        nth: z.int().nullable(),
      }),
    ),
  }),
  run: async ({ actor, db, may, now, school }, { classId, classSubjectId, term }) => {
    const { personId } = actor;
    const asked = { area: "attendance", classId, db, now, personId, school } as const;
    const isTheirs = await readTheirSubjects(asked);

    if (!may("see", "attendance") || !isTheirs(classSubjectId ?? "")) {
      return refuse("nothing");
    }

    const { documents } = await readDiary({
      classId,
      classSubjectIds: null,
      db,
      now,
      onlySubjectId: classSubjectId,
      school,
      termKey: term === WHOLE_YEAR ? null : term,
    });

    const isByLesson = getTaken(await readClassDays({ classId, db })).every === "lesson";

    // Taken once for everybody, each teacher's document of a term has the very same squares.
    const { students, times } = toGrid({
      documents: isByLesson
        ? documents
        : [...new Map(documents.map((one) => [one.termKey, one])).values()],
      isByLesson,
    });

    return times.length === 0
      ? refuse("nothing")
      : { after: { students: students.length, term }, before: null, output: { students, times } };
  },
  target: ({ classId }) => ({ class: classId }),
});

const ADULTS = {
  columns: { relation: true },
  orderBy: { createdAt: "asc" },
  // Whoever the school may no longer talk to about a child isn't on a list to call from.
  where: { getsMessages: true },
  with: {
    adult: {
      columns: { calledName: true, familyName: true, givenName: true, id: true },
      with: {
        contacts: {
          columns: { address: true },
          orderBy: { createdAt: "asc" },
          where: { returnedAt: { isNull: true }, stoppedAt: { isNull: true } },
        },
      },
    },
  },
} as const;

/** Who is in a class today, with what a trip or a form asks of each. Taking it is in the history. */
export const exportStudents = defineSchoolChange({
  area: "exports",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "exportStudents",
  output: z.object({ rows: z.array(z.array(z.string())) }),
  run: async ({ db, may, now, school }, { classId }) => {
    if (!may("see", "people")) {
      return refuse("nothing");
    }

    const places = await db.query.enrollments.findMany({
      // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
      orderBy: { number: "asc", person: { searchName: "asc" } },
      where: { AND: [openOn({ now, schools: [school] })], classId },
      with: { person: { with: { adults: ADULTS, merged: { with: { adults: ADULTS } } } } },
    });

    if (places.length === 0) {
      return refuse("nothing");
    }

    const { year } = foundRow(
      await db.query.schoolClasses.findFirst({
        columns: {},
        where: { id: classId },
        with: { year: { columns: { rules: true } } },
      }),
    );

    const { languages, stages } = yearRulesSchema.parse(year.rules);
    const [language = ""] = languages;
    const grades = stages.flatMap((stage) => stage.grades);
    const seesFamily = may("see", "contacts");

    const rows = places.map(({ gradeKey, number, person }) => {
      const records = [person, ...person.merged];
      const grade = grades.find(({ key }) => key === gradeKey);
      const address = records.find(({ homeAddress }) => homeAddress)?.homeAddress;
      const links = records.flatMap(({ adults }) => adults);

      const family = [...new Map(links.map((link) => [link.adult.id, link])).values()].map(
        ({ adult, relation }) =>
          [
            `${toFullName(adult)} (${relation})`,
            ...new Set(adult.contacts.map((contact) => contact.address)),
          ].join(" "),
      );

      return [
        String(number ?? ""),
        person.familyName ?? "",
        person.givenName,
        person.calledName ?? "",
        person.birthDate ? toIsoDay(person.birthDate) : "",
        grade ? readName({ language, languages, name: grade.name }) : gradeKey,
        person.officialNumbers
          ? numbersSchema
              .parse(JSON.parse(unseal(person.officialNumbers)))
              .map(({ label, value }) => `${label} ${value}`)
              .join("; ")
          : "",
        seesFamily && address ? unseal(address) : "",
        seesFamily ? family.join("; ") : "",
      ];
    });

    return { after: { students: rows.length }, before: null, output: { rows } };
  },
  target: ({ classId }) => ({ class: classId }),
});
