import "server-only";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { getTaken } from "../attendance/roll-slots";
import { toDate, toDay } from "../day/day-date";
import { readClassDays } from "../day/read-class";
import { getFullName } from "../day/shown-name";
import { type MarkBook, readMarkBook } from "../marks/read-mark-book";
import { getWords } from "../places/place-words";
import { type YearRules } from "../places/year-schema";
import { findSchoolPlace } from "../schools/school-place";
import { type DiaryDocument, type DiaryFacts } from "./diary-schema";
import { type DiaryRange, type DiaryStudent, readRolls, toMonths } from "./read-diary-attendance";
import { toDiaryMarks } from "./read-diary-marks";
import { readTaught, toTaughtLines } from "./read-diary-taught";

/** Whoever gives classes, by the role a school gives them. */
const TEACHES = ["substitute", "teacher", "teacherAlone"];

type Term = YearRules["terms"][number];

/** Who taught each subject in a term, or teaches it now when the school wrote nobody down for it then. */
async function readTeachers({ classId, db }: { classId: string; db: SchoolsDb }) {
  const roles = await db.schoolRole.findMany({
    include: { person: true },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    where: {
      OR: [{ classId }, { classSubject: { classId } }, { reach: "school", role: "teacherAlone" }],
      role: { in: TEACHES },
    },
  });

  return ({ classSubjectId, term }: { classSubjectId: string; term: Term }) => {
    const nextDay = toDate(addIsoDays({ day: term.ends, days: 1 }));

    const inTerm = roles.filter(
      ({ endsAt, startsAt }) => startsAt < nextDay && (!endsAt || endsAt >= toDate(term.starts)),
    );

    const held = inTerm.length > 0 ? inTerm : roles.filter(({ endsAt }) => endsAt === null);
    const own = held.filter((role) => role.classSubjectId === classSubjectId);
    const named = own.length > 0 ? own : held.filter((role) => role.classSubjectId === null);
    return [...new Map(named.map(({ person }) => [person.id, getFullName(person)])).values()];
  };
}

function listStudents({
  book,
  hasNumbers,
  stays,
}: {
  book: MarkBook;
  /** The school keeps its lists by number. By name, one beside each only looks out of order. */
  hasNumbers: boolean;
  stays: readonly (DiaryStudent["stays"][number] & { personId: string })[];
}) {
  const staysOf = Map.groupBy(stays, ({ personId }) => personId);

  return book.students.map(({ enrollmentId, name, number, personId }) => ({
    enrollmentId,
    name: name.full,
    number: hasNumbers ? number : null,
    personId,
    stays: (staysOf.get(personId) ?? []).map(({ endsOn, id, startsOn }) => ({
      endsOn,
      id,
      startsOn,
    })),
  }));
}

/** Subjects with an attendance of their own are handed in one by one, and the rest by who teaches them. */
function groupSubjects({
  isByLesson,
  subjectIds,
  teachersOf,
}: {
  isByLesson: boolean;
  subjectIds: readonly string[];
  teachersOf: (classSubjectId: string) => string[];
}): string[][] {
  return isByLesson
    ? subjectIds.map((id) => [id])
    : [...Map.groupBy(subjectIds, (id) => teachersOf(id).join("\n")).values()];
}

/** A class's diary, in the documents its teachers hand in: every term asked for, from its first day until today. */
export async function readDiary({
  classId,
  classSubjectIds,
  db,
  now,
  onlySubjectId,
  school,
  termKey,
}: {
  classId: string;
  /** Every subject of the class when it's left out. */
  classSubjectIds: readonly string[] | null;
  db: SchoolsDb;
  now: Date;
  /** One of them alone. */
  onlySubjectId: string | null;
  school: SchoolFacts;
  /** Every term that began when it's null. */
  termKey: string | null;
}): Promise<DiaryFacts> {
  const book = await readMarkBook({ classId, classSubjectIds, db, now, school });
  const { rules, subjects, today, year } = book;
  const classDays = await readClassDays({ classId, db });
  const place = findSchoolPlace(school);
  const [language = "en"] = rules.languages;

  const { createdAt, gradeKeys } = await db.schoolClass.findUniqueOrThrow({
    select: { createdAt: true, gradeKeys: true },
    where: { id: classId },
  });

  const begun = rules.terms.filter(({ starts }) => starts <= today);
  const terms = begun.filter(({ key }) => termKey === null || key === termKey);
  const range: DiaryRange = { from: terms[0]?.starts ?? today, until: today };

  // Before the class was in Zoonk, and today until it's over, nothing is missing.
  const due: DiaryRange = { from: toDay(createdAt), until: addIsoDays({ day: today, days: -1 }) };
  const subjectIds = onlySubjectId ? [onlySubjectId] : subjects.map(({ id }) => id);
  const rolls = await readRolls({ classId, classSubjectIds: subjectIds, db, range });
  const { credits, taught } = await readTaught({ classSubjectIds: subjectIds, db, range });
  const teachersOf = await readTeachers({ classId, db });

  const stays = await db.enrollment.findMany({
    orderBy: { startsOn: "asc" },
    select: { endsOn: true, id: true, personId: true, startsOn: true },
    where: { classId },
  });

  const students = listStudents({ book, hasNumbers: place.rollOrder === "number", stays });
  const isByLesson = getTaken(classDays).every === "lesson";

  const toDocument = (term: Term, ids: string[]): DiaryDocument => {
    const inTerm = { from: term.starts, until: term.ends < today ? term.ends : today };

    const here = students.filter(({ stays: own }) =>
      own.some(
        ({ endsOn, startsOn }) =>
          startsOn <= toDate(term.ends) && (!endsOn || endsOn >= toDate(term.starts)),
      ),
    );

    const asked = { classDays, classSubjectIds: ids, due, range: inTerm };

    return {
      classSubjectIds: ids,
      id: `${classId}:${term.key}:${ids[0]}`,
      marks: ids.flatMap(
        (classSubjectId) =>
          toDiaryMarks({ book, classSubjectId, language, students: here, termKey: term.key }) ?? [],
      ),
      months: toMonths({ ...asked, here: place.diary.here, rolls, students: here }),
      taught: toTaughtLines({ ...asked, taught }),
      teachers: [...new Set(ids.flatMap((classSubjectId) => teachersOf({ classSubjectId, term })))],
      termKey: term.key,
    };
  };

  const documents = terms.flatMap((term) =>
    groupSubjects({
      isByLesson,
      subjectIds,
      teachersOf: (classSubjectId) => teachersOf({ classSubjectId, term }),
    }).map((ids) => toDocument(term, ids)),
  );

  const grades = rules.stages.flatMap((stage) => stage.grades);

  return {
    asks: { certifies: place.diary.certifies, here: place.diary.here, signs: place.diary.signs },
    className: book.className,
    codes: rules.attendance.codes.map(({ label, short }) => ({ label, short })),
    credits,
    crestUrl: school.crestUrl,
    documents: documents.filter(
      ({ marks, months, taught: lines }) => marks.length + months.length + lines.length > 0,
    ),
    gradeNames: grades.flatMap(({ key, name }) => (gradeKeys.includes(key) ? [name] : [])),
    language,
    languages: rules.languages,
    place: rules.place,
    schoolName: school.name,
    subjects,
    terms: begun.map(({ key, name }) => ({ key, name })),
    words: { ...getWords({ language, place }), ...rules.words[language] },
    yearName: year.name,
  };
}
