import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { YEAR_ENDED } from "../access/school-day";
import { getMainGrade } from "../day/read-class";
import { type ShownName, nameClassmates, sortClassmates } from "../day/shown-name";
import { type Scale } from "../places/place-schema";
import { findSchoolPlace } from "../schools/school-place";
import { findScale, haveOneScale, readContribution } from "./book-cell";
import { type BookAsked, type BookRows, readBookRows } from "./book-rows";
import { type BookTerm, type TermPlace, readRecovery, readTerm } from "./book-term";
import { type Cell, NOT_OWED, type WorkSays } from "./cell";
import { type Contribution } from "./closed-term";
import { getKind, toBookColumn } from "./mark-columns";

export type BookStudent = {
  enrollmentId: string;
  gradeKey: string;
  /** Their last day here has passed. Their row stays until the year is closed. */
  hasLeft: boolean;
  name: ShownName;
  number: number | null;
  personId: string;
  scale: Scale | null;
};

/** Everyone who was in the class, in the school's order. Someone who left and came back has one row. */
function listStudents({
  now,
  rows: { places, rules, toDayHere },
  school,
}: Pick<BookAsked, "now" | "school"> & { rows: BookRows }): BookStudent[] {
  const { languages, rollOrder } = findSchoolPlace(school);
  const latest = [...new Map(places.map((place) => [place.personId, place])).values()];
  const nameOf = nameClassmates(latest.map(({ number, person }) => ({ ...person, number })));
  const today = toDayHere(now);

  return sortClassmates({ language: languages[0] ?? "en", order: rollOrder, students: latest }).map(
    (place) => ({
      enrollmentId: place.id,
      gradeKey: place.gradeKey,
      hasLeft: place.endsOn !== null && place.endsOn < today && place.whyEnded !== YEAR_ENDED,
      name: nameOf({ ...place.person, number: place.number }),
      number: place.number,
      personId: place.person.id,
      scale: findScale(rules, place),
    }),
  );
}

/**
 * A class's marks, worked out as they stand: what each column holds, what each term adds up to and what was
 * closed. Someone who changed class in the year has the marks of both, and someone who left keeps theirs.
 */
export async function readMarkBook(asked: BookAsked) {
  const rows = await readBookRows(asked);
  const { classId, columns, places, placesOf, rules, subjects, year } = rows;
  // A class's page asks for each term several times: for its table, its year and its report cards.
  const terms = new Map<string, BookTerm>();

  const termOf = (personId: string, place: TermPlace): BookTerm => {
    const key = `${personId}:${place.subjectKey}:${place.termKey}`;
    const term = terms.get(key) ?? readTerm({ personId, rows, ...place });
    terms.set(key, term);
    return term;
  };

  /** A student of this class and their term, by one of its columns. The year's own for a second exam's. */
  const findPlace = (enrollmentId: string, columnId: string) => {
    const place = places.find(({ id }) => id === enrollmentId);
    const column = columns.find((one) => one.id === columnId && one.classId === classId);

    if (!place || !column) {
      return null;
    }

    const { classSubjectId, isRecovery, termKey } = column;
    const subjectKey = rows.subjectKeyOf.get(classSubjectId) ?? "";
    const term = isRecovery ? null : termOf(place.personId, { subjectKey, termKey });
    const stays = (placesOf.get(place.personId) ?? []).filter((one) => one.classId === classId);
    return { column, stays, term };
  };

  /**
   * What the work and whoever typed say now, whatever was closed. A closed term is read in the grade it was
   * earned in, and one that's open in the grade they're in.
   */
  const livePartOf = (enrollmentId: string, columnId: string): Contribution | null => {
    const found = findPlace(enrollmentId, columnId);

    if (!found) {
      return null;
    }

    const { column, stays, term } = found;
    const gradeKey = term?.gradeKey ?? stays.at(-1)?.gradeKey ?? "";

    return readContribution({
      column,
      rows,
      stays: term?.closedAt
        ? stays.map((place) => ({ ...place, gradeKey }))
        : stays.filter((place) => haveOneScale(rules, [place, { gradeKey }], getKind(column))),
    });
  };

  return {
    classId,
    classIds: [classId, ...rows.otherClassIds],
    className: rows.name,
    columns: columns
      .filter((column) => column.classId === classId)
      .map((column) => toBookColumn(column)),
    grade: getMainGrade(rows.row),
    livePartOf,
    /** One student in one of this class's columns: what their closed term has, or else what's there now. */
    partOf: (enrollmentId: string, columnId: string): Contribution | null => {
      const term = findPlace(enrollmentId, columnId)?.term;
      const live = livePartOf(enrollmentId, columnId);

      return live && term?.closedAt
        ? (term.parts.find((part) => part.columnId === columnId) ?? { ...live, cell: NOT_OWED })
        : live;
    },
    /** Every class they were in this year, the first one first. */
    placesOf: (personId: string) =>
      (placesOf.get(personId) ?? []).map((place) => ({ classId: place.classId, id: place.id })),
    recoveryOf: (personId: string, subjectKey: string): Cell | null =>
      readRecovery({ personId, rows, subjectKey }),
    rules,
    students: listStudents({ now: asked.now, rows, school: asked.school }),
    /** Of a subject of this class, or of one a student left. Undefined for one this class doesn't have. */
    subjectKeyOf: (classSubjectId: string) => rows.subjectKeyOf.get(classSubjectId),
    subjects,
    termOf,
    timeZone: asked.school.timeZone,
    today: toIsoDay(rows.toDayHere(asked.now)),
    /** What the work of a column says of one of its students, whatever a person wrote over it. */
    workOf: ({ columnId, enrollmentId }: Contribution): WorkSays | null => {
      const assignment = columns.find(({ id }) => id === columnId)?.assignment;
      return assignment ? rows.work.says(enrollmentId, assignment) : null;
    },
    year: { id: year.id, name: year.name, state: year.state },
  };
}

export type MarkBook = Awaited<ReturnType<typeof readMarkBook>>;
