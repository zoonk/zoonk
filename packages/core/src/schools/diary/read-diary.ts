import "server-only";
import { foundRow } from "@zoonk/db";
import { addIsoDays, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { getTaken } from "../attendance/roll-slots";
import { readClassDays } from "../day/read-class";
import { tellFullNamesApart } from "../day/shown-name";
import { type MarkBook, readMarkBook } from "../marks/read-mark-book";
import { hasClasses } from "../places/cycle";
import { getWords } from "../places/place-words";
import { type YearRules } from "../places/year-schema";
import { findSchoolPlace } from "../schools/school-place";
import { type DiaryDocument, type DiaryFacts } from "./diary-schema";
import { type DiaryRange, type DiaryStudent, readRolls, toMonths } from "./read-diary-attendance";
import { toDiaryMarks } from "./read-diary-marks";
import { readTaught, toTaughtLines } from "./read-diary-taught";
import { findSigners, readDiaryRoles } from "./read-diary-teachers";

type Term = YearRules["terms"][number];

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
  const all = book.students.map(({ name, number }) => ({ full: name.full, number }));
  const toldApart = tellFullNamesApart(all);

  return book.students.map(({ enrollmentId, name: { full }, number, personId }) => ({
    enrollmentId,
    // Beside a number, the name is whole already.
    name: hasNumbers && number !== null ? full : toldApart({ full, number }),
    number: hasNumbers ? number : null,
    personId,
    stays: (staysOf.get(personId) ?? []).map(({ endsOn, id, startsOn }) => ({
      endsOn,
      id,
      startsOn,
    })),
    toldApart: toldApart({ full, number }),
  }));
}

/** Subjects with an attendance of their own are handed in one by one, and the rest by who teaches them. */
function groupSubjects({
  isByLesson,
  signersOf,
  subjectIds,
}: {
  isByLesson: boolean;
  signersOf: (classSubjectId: string) => string[];
  subjectIds: readonly string[];
}): string[][] {
  return isByLesson
    ? subjectIds.map((id) => [id])
    : [...Map.groupBy(subjectIds, (id) => signersOf(id).join("\n")).values()];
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

  const { createdAt, gradeKeys } = foundRow(
    await db.query.schoolClasses.findFirst({
      columns: { createdAt: true, gradeKeys: true },
      where: { id: classId },
    }),
  );

  const begun = rules.terms.filter(({ starts }) => starts <= today);
  const terms = begun.filter(({ key }) => termKey === null || key === termKey);
  const range: DiaryRange = { from: terms[0]?.starts ?? today, until: today };

  // Before the class was in Zoonk, and today until it's over, nothing is missing.
  const due: DiaryRange = {
    from: toIsoDay(createdAt),
    until: addIsoDays({ day: today, days: -1 }),
  };

  const subjectIds = onlySubjectId ? [onlySubjectId] : subjects.map(({ id }) => id);
  const rolls = await readRolls({ classId, classSubjectIds: subjectIds, db, range });
  const { credits, taught } = await readTaught({ classSubjectIds: subjectIds, db, range });
  const roles = await readDiaryRoles({ classId, db, timeZone: school.timeZone });

  const stays = await db.query.enrollments.findMany({
    columns: { endsOn: true, id: true, personId: true, startsOn: true },
    orderBy: { startsOn: "asc" },
    where: { classId },
  });

  const students = listStudents({ book, hasNumbers: place.rollOrder === "number", stays });
  const isByLesson = getTaken(classDays).every === "lesson";

  const toRange = (term: Term): DiaryRange => ({
    from: term.starts,
    until: term.ends < today ? term.ends : today,
  });

  const signersOf = ({ classSubjectId, term }: { classSubjectId: string; term: Term }) => {
    const { from, until } = toRange(term);

    const written = taught.filter(
      (one) =>
        one.classSubjectId === classSubjectId &&
        !one.isSkipped &&
        from <= one.day &&
        one.day <= until,
    );

    // Where nobody writes what each lesson taught, every day with classes counts.
    const days =
      written.length > 0
        ? written.map(({ day }) => day)
        : classDays.calendar.flatMap((day) =>
            hasClasses(day) && from <= day.date && day.date <= until ? [day.date] : [],
          );

    return findSigners({ classSubjectId, lessons: days, roles, rolls });
  };

  const toDocument = (term: Term, ids: string[]): DiaryDocument => {
    const inTerm = toRange(term);

    const here = students.filter(({ stays: own }) =>
      own.some(
        ({ endsOn, startsOn }) =>
          startsOn <= parseIsoDay(term.ends) && (!endsOn || endsOn >= parseIsoDay(term.starts)),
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
      teachers: [...new Set(ids.flatMap((classSubjectId) => signersOf({ classSubjectId, term })))],
      termKey: term.key,
    };
  };

  const documents = terms.flatMap((term) =>
    groupSubjects({
      isByLesson,
      signersOf: (classSubjectId) => signersOf({ classSubjectId, term }),
      subjectIds,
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
