import "server-only";
import { desc } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { inClassOn, listClassmates } from "../attendance/expected-students";
import { roomSchema, subjectGradesSchema } from "../classes/class-shape";
import { findFollowed } from "../classes/find-followed";
import { nameCourses } from "../classes/name-courses";
import { shownNameSchema } from "../day/see-class";
import { readTheirSubjects } from "../day/their-subjects";
import { findPlace } from "../places/find-place";
import { localizedSchema } from "../places/place-schema";
import { orderSubjects } from "../places/subject-order";
import { hasLessons } from "../plans/school-plan";
import { listClassCourses } from "../work/class-course";
import { listAskedItems, listClassLessons } from "../work/class-place";
import { readClassToGive } from "../work/given-to";
import { listAway } from "./list-away";
import { readRoomRules } from "./room-rules";

export const roomViewSchema = z.object({
  /** How old the youngest grade of the class is, whom what's asked must suit. */
  age: z.int().nullable(),
  /** The bank's questions this class was already asked in this subject. */
  askedItemIds: z.array(z.string()),
  classId: z.string(),
  className: z.string(),
  classSubjectId: z.string(),
  /** The course each grade follows here, with how old its students are. */
  courses: z.array(z.object({ age: z.int(), courseId: z.string(), gradeKey: z.string() })),
  day: z.iso.date(),
  /** The official topics each of its grades follows in this subject. */
  follows: z.array(
    z.object({ curriculum: z.string(), gradeKey: z.string(), subjectKey: z.string() }),
  ),
  /** Without our lessons, the only questions there are to ask are a test's own. */
  hasLessons: z.boolean(),
  /** Whether a question with a picture can be shown to everyone. */
  hasProjector: z.boolean(),
  languages: z.array(z.string()),
  /** The official topics of its last class in this subject, or of today's. */
  lastItemIds: z.array(z.string()),
  lessonIds: z.array(z.string()),
  /** False where paper cards aren't offered, and a teacher counts hands. */
  offersCards: z.boolean(),
  place: z.string(),
  /** Who is looking, by their id at this school. */
  seenBy: z.string(),
  students: z.array(
    z.object({
      enrollmentId: z.string(),
      isAway: z.boolean(),
      name: shownNameSchema,
      /** On their card, and theirs for as long as they're in the class. */
      number: z.int().nullable(),
    }),
  ),
  /** Those this person teaches here. */
  subjects: z.array(z.object({ id: z.string(), key: z.string(), name: localizedSchema })),
  /** The tables this class last raced in, by enrollment. */
  teams: z.array(z.array(z.string())),
});

const MOST_LOOKED_BACK = 12;

async function readLastTeams({ classId, db }: { classId: string; db: SchoolsDb }) {
  const checks = await db.query.assignments.findMany({
    columns: { rules: true },
    limit: MOST_LOOKED_BACK,
    orderBy: { createdAt: "desc" },
    where: { classId, kind: "quickCheck" },
  });

  return checks.map(({ rules }) => readRoomRules(rules).teams).find((teams) => teams.length > 0);
}

/** What the class had last, by what was taught or, before anybody said so, by what was planned. */
async function readLastItems({
  classSubjectId,
  day,
  db,
}: {
  classSubjectId: string;
  day: Date;
  db: SchoolsDb;
}): Promise<string[]> {
  const last = await db.query.classSessions.findFirst({
    columns: { itemIds: true, taughtItemIds: true },
    orderBy: (row) => [desc(row.day), desc(row.slot)],
    where: {
      OR: [{ itemIds: { ne: [] } }, { taughtItemIds: { ne: [] } }],
      classSubjectId,
      day: { lte: day },
      state: { ne: "skipped" },
    },
  });

  if (!last) {
    return [];
  }

  return last.taughtItemIds.length > 0 ? last.taughtItemIds : last.itemIds;
}

/** Everything a teacher needs to ask the whole room something: who's here, and where the class is. */
export const seeRoom = defineSchoolRead({
  area: "teaching",
  complete: async (seen) => seen && { ...seen, subjects: await nameCourses(seen.subjects) },
  forChangers: true,
  input: z.strictObject({ classId: uuidSchema(), classSubjectId: uuidSchema().optional() }),
  name: "seeRoom",
  output: roomViewSchema.nullable(),
  run: async ({ actor, db, now, school }, { classId, classSubjectId: asked }) => {
    const given = await readClassToGive({ classId, db, now, school });

    if (!given.isYearOpen) {
      return null;
    }

    const isTheirs = await readTheirSubjects({
      area: "teaching",
      classId,
      db,
      now,
      personId: actor.personId,
      school,
    });

    const subjects = await db.query.classSubjects.findMany({
      orderBy: { id: "asc" },
      where: { classId },
      with: { assignments: { columns: { id: true }, limit: 1, orderBy: { id: "asc" } } },
    });

    const own = orderSubjects(subjects, given.rules).filter(({ id }) => isTheirs(id));

    // Its questions come from a course, so a subject that follows one goes first.
    const following = own.filter(({ grades }) =>
      subjectGradesSchema.parse(grades).some(({ course }) => course),
    );

    const subject =
      own.find(({ id }) => id === asked) ??
      following.find(({ assignments }) => assignments.length > 0) ??
      following[0] ??
      own[0];

    if (!subject) {
      return null;
    }

    const { rules, schoolClass, today } = given;
    const day = parseIsoDay(today);
    const classSubjectId = subject.id;
    const students = await listClassmates({ db, school, where: inClassOn({ classId, day }) });
    const away = await listAway({ classId, day, db });
    const courses = await listClassCourses({ classSubjectId, db, given });

    const nameOf = (key: string) =>
      rules.subjects.find((one) => one.key === key)?.name ?? { en: key };

    const { subjectKey } = subject;
    const ages = schoolClass.gradeKeys.flatMap((gradeKey) => given.ageOf(gradeKey) ?? []);

    return {
      age: ages.length > 0 ? Math.min(...ages) : null,
      askedItemIds: await listAskedItems({ classSubjectId, db }),
      classId,
      className: schoolClass.name,
      classSubjectId,
      courses,
      day: today,
      follows: schoolClass.gradeKeys.flatMap((gradeKey) => {
        const curriculum = findFollowed({ gradeKey, rules, subject });
        return curriculum ? [{ curriculum, gradeKey, subjectKey }] : [];
      }),
      hasLessons: hasLessons(school.plan),
      hasProjector:
        roomSchema.safeParse(schoolClass.room).data?.has?.includes("projector") ?? false,
      languages: rules.languages,
      lastItemIds: await readLastItems({ classSubjectId, day, db }),
      lessonIds: await listClassLessons({ classSubjectId, db }),
      offersCards:
        findPlace({ changes: school.settings.place, code: school.place }).answerCards !== false,
      place: school.place,
      seenBy: actor.personId,
      students: students.map(({ enrollmentId, name, number }) => ({
        enrollmentId,
        isAway: away.has(enrollmentId),
        name,
        number,
      })),
      subjects: own.map(({ id, subjectKey: key }) => ({ id, key, name: nameOf(key) })),
      teams: (await readLastTeams({ classId, db })) ?? [],
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
