import "server-only";
import { type Filter, foundRow, jsonAt } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { giveSchoolCertificate } from "../../certificates/give-school-certificate";
import { loadCatalogCourse } from "../../courses/training-courses";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { getFullName, getInitials } from "../day/shown-name";
import { listPersonIds } from "../people/person-ids";
import { findClassCourse, inYearOf } from "../work/class-course";
import { findSelfInClass } from "../work/student-in-class";

/** Every certificate of a course a student finished. A teacher's own training is another kind of row. */
const STUDENTS = {
  RAW: (row) => jsonAt(row.details, ["isStudents"]).eq(true),
} satisfies Filter<"certificates">;

/** "A. M.": all that whoever checks a child's certificate reads of them. */
export function toPublicInitials(person: Parameters<typeof getInitials>[0]): string {
  return Array.from(getInitials(person), (letter) => `${letter}.`).join(" ");
}

/**
 * The certificate of a course this student finished, for good: asked for again, it's the same one. It's given
 * when their last lesson ends, and from the subject's page when that moment was missed.
 */
export const takeCertificate = defineSchoolChange({
  area: "learning",
  audiences: ["student"],
  input: z.strictObject({ classSubjectId: uuidSchema(), courseId: uuidSchema() }),
  isOnPhone: true,
  isOwnWork: true,
  load: ({ courseId }) => loadCatalogCourse(courseId),
  name: "takeCertificate",
  needsLessons: true,
  output: z.object({
    code: z.string(),
    completedOn: z.iso.date(),
    name: z.string(),
    personId: uuidSchema(),
    title: z.string(),
  }),
  run: async (given, { classSubjectId, courseId }) => {
    const { actor, db, loaded: course, now, school } = given;
    const { personId } = actor;
    const found = await findSelfInClass(given);

    const followed =
      found &&
      (await findClassCourse({
        classSubjectId,
        db,
        gradeKey: found.student.gradeKey,
        rules: found.rules,
      }));

    // Without the school's name it would prove nothing, so it waits until our team knows the school.
    if (!found || !course?.isWhole || followed?.courseId !== courseId || !school.isConfirmed) {
      return refuse("notFinished");
    }

    const lessonIds = course.lessons.map(({ id }) => id);

    const works = await db.query.works.findMany({
      columns: { finishedAt: true },
      where: {
        ...inYearOf(classSubjectId),
        assignment: { lessonId: { in: lessonIds } },
        personId: { in: await listPersonIds(db, personId) },
        state: { ne: "started" },
      },
      with: { assignment: { columns: { lessonId: true } } },
    });

    const done = Map.groupBy(works, ({ assignment }) => assignment.lessonId);

    if (lessonIds.some((id) => !done.has(id))) {
      return refuse("notFinished");
    }

    const person = foundRow(await db.query.schoolPeople.findFirst({ where: { id: personId } }));

    // The day the last lesson was first finished. Doing one again later moves nothing.
    const ends = [...done.values()].flatMap((tries) => {
      const finished = tries.flatMap(({ finishedAt }) => finishedAt?.getTime() ?? []);
      return finished.length > 0 ? [Math.min(...finished)] : [];
    });

    const lastEnd = ends.length > 0 ? new Date(Math.max(...ends)) : now;

    const { code, completedOn } = await giveSchoolCertificate(db, {
      completedOn: getSchoolDay({ now: lastEnd, timeZone: school.timeZone }),
      course,
      // What it took a child is between them and their school.
      details: {
        category: course.category,
        isStudents: true,
        lessonsStudied: 0,
        minutes: null,
        topics: course.topics,
      },
      holder: { id: personId, publicName: toPublicInitials(person) },
      issuer: { id: school.id, name: school.name },
      now,
    });

    return {
      after: {},
      before: null,
      output: {
        code,
        completedOn: toIsoDay(completedOn),
        name: getFullName(person),
        personId,
        title: course.title,
      },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

const certificateSchema = z
  .object({
    code: z.string(),
    completedOn: z.iso.date(),
    /** The course's own, which its paper is written in. */
    language: z.string(),
    title: z.string(),
  })
  .meta({ id: "StudentCertificate" });

/** What a student finished, in any of their years here, with what its paper says: their whole name and the school. */
export const seeCertificates = defineSchoolRead({
  area: "learning",
  audiences: ["family", "staff", "student"],
  input: z.strictObject({ personId: uuidSchema() }),
  isOnPhone: true,
  name: "seeCertificates",
  needsLessons: true,
  output: z.object({
    certificates: z.array(certificateSchema),
    name: z.string(),
    school: z.object({ crestUrl: z.string().nullable(), name: z.string(), place: z.string() }),
  }),
  run: async ({ db, school: { crestUrl, name, place } }, { personId }) => {
    const person = foundRow(await db.query.schoolPeople.findFirst({ where: { id: personId } }));

    const rows = await db.query.certificates.findMany({
      orderBy: { completedOn: "desc" },
      where: { ...STUDENTS, holderId: { in: await listPersonIds(db, personId) } },
    });

    return {
      certificates: rows.flatMap(({ code, completedOn, language, title }) =>
        completedOn
          ? [{ code, completedOn: toIsoDay(completedOn), language, title: title ?? "" }]
          : [],
      ),
      name: getFullName(person),
      school: { crestUrl, name, place },
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
