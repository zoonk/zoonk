import { type Place } from "../places/find-place";
import { isForGrownUps } from "../places/grown-ups";
import { type GradeName, listGradeNames, readGrades } from "../places/read-grades";
import { type Person, toPerson } from "./compare-people";
import { type DuolingoClass, type DuolingoRow, isName, listDuolingoClasses } from "./duolingo";
import { type Judge } from "./find-same-people";
import { type ListAnswers, type ListClass, type RowDoubt } from "./list-contract";
import { findFirstName, readPersonName } from "./read-person-name";
import { type ExistingPeople, type UnderstoodList, settlePeople } from "./settle-people";
import { getListLanguage } from "./understand-list";

const WORDS = /[\s,;:()[\]–—]+/u;
/** "7th", "7º" and "7." are a place in a row. "Spanish 7" is a level as often as a grade. */
const BARE_NUMBER = /^\d+$/u;

/**
 * The grade a class's name says in words, as "7th Grade Spanish" does. Empty for a number alone, and for a period, a
 * block or an hour: whoever brings the list says those.
 */
function readGradeInName(name: string, grades: GradeName[]): string[] {
  const words = name.split(WORDS).filter(Boolean);

  const said = words.slice(1).flatMap((second, index) => {
    const first = words[index] ?? "";
    const pair = `${first} ${second}`;
    const isWorded = /\p{L}{3,}/u.test(pair) && /\d/u.test(pair) && !BARE_NUMBER.test(first);
    return isWorded ? [readGrades({ grades, typed: pair }) ?? []] : [];
  });

  const found = new Set(said.filter((keys) => keys.length > 0).map((keys) => keys.join(" ")));
  const [only = ""] = found;
  return found.size === 1 ? only.split(" ") : [];
}

/** A report's line in the order it was read, which never changes. */
const toRowId = (index: number) => `duolingo.${index}`;

function toListClass({
  answers,
  existing,
  from: { name, room },
  grades,
  place,
}: {
  answers: ListAnswers;
  existing: ExistingPeople;
  from: DuolingoClass;
  grades: GradeName[];
  place: Place;
}): ListClass {
  const order = grades.map(({ key }) => key);
  const findHere = (key: string) => existing.classes?.findLast((one) => one.key === key)?.gradeKeys;
  const { classForRest } = answers;

  const said =
    findHere(name) ??
    answers.classes[name] ??
    findHere(room) ??
    answers.classes[room] ??
    (classForRest?.name === room ? classForRest.gradeKeys : readGradeInName(room, grades));

  return {
    gradeKeys: isForGrownUps(place) ? order : order.filter((key) => said.includes(key)),
    key: name,
    name,
    shift: null,
  };
}

const inClass = (key: string, { fullName }: Person) => `${key} ${fullName}`;

/** Which one of its name each student is in a class. Most reports have first names, so two of one is no rare thing. */
function countNames(people: readonly Person[]): ReadonlyMap<string, readonly string[]> {
  const called = new Map<string, string[]>();

  for (const entry of people) {
    for (const key of entry.person.classKeys) {
      const name = inClass(key, entry);
      called.set(name, [...(called.get(name) ?? []), entry.person.id]);
    }
  }

  return called;
}

/**
 * Whoever the school has in this class by this very name is that student, as is the only one of that name in the class's
 * grade: a language is often a class beside their own. Two accounts of one name in a class are the first and the second
 * of that name there, and where the school has fewer, somebody says whether they're one.
 */
function judgeWith({
  classes,
  existing,
  listed: students,
}: {
  classes: readonly ListClass[];
  existing: ExistingPeople;
  listed: ExistingPeople["students"];
}): Judge {
  const hereCalled = countNames(existing.students.map((person) => toPerson(person, true)));
  const listedCalled = countNames(students.map((person) => toPerson(person, false)));

  const gradesOf = new Map(
    existing.students.map(({ grades = {}, id }) => [id, Object.values(grades)] as const),
  );

  const isInGrade = (here: Person, listed: Person) =>
    classes.some(
      ({ gradeKeys, key }) =>
        listed.person.classKeys.includes(key) &&
        gradesOf.get(here.person.id)?.some((grade) => gradeKeys.includes(grade)),
    );

  const judge: Judge = (first, second) => {
    if ((first.isHere && second.isHere) || first.fullName !== second.fullName) {
      return null;
    }

    const shared = first.person.classKeys.find((key) => second.person.classKeys.includes(key));
    const name = shared === undefined ? "" : inClass(shared, first);

    const placeOf = ({ isHere, person }: Person) =>
      (isHere ? hereCalled : listedCalled).get(name)?.indexOf(person.id);

    if (shared !== undefined && first.isHere !== second.isHere) {
      return placeOf(first) === placeOf(second) ? "same" : "apart";
    }

    if (shared !== undefined) {
      const known = hereCalled.get(name)?.length ?? 0;
      return Math.max(placeOf(first) ?? 0, placeOf(second) ?? 0) < known ? "apart" : "ask";
    }

    if (first.isHere === second.isHere) {
      return null;
    }

    const [here, listed] = first.isHere ? [first, second] : [second, first];

    const isWholeName = here.words.length > 1;
    const verdict = isInGrade(here, listed) ? "same" : "ask";
    return isWholeName ? verdict : null;
  };

  return judge;
}

/** Duolingo's own reports, read by their columns. The same answers and doubts as any list's. */
export function understandDuolingo({
  answers,
  existing = { staff: [], students: [] },
  place,
  rows,
}: {
  answers: ListAnswers;
  /** Classes and students by the class's whole name, as the report writes it. */
  existing?: ExistingPeople;
  place: Place;
  rows: readonly DuolingoRow[];
}): { groups: DuolingoClass[]; list: UnderstoodList } {
  const grades = listGradeNames(place.stages);

  const filled = rows.map((row) => ({
    ...row,
    room: row.room || answers.classForRest?.name || "",
  }));

  const groups = listDuolingoClasses({
    learnedIn: new Map(existing.classes?.map(({ key, languages = [] }) => [key, languages])),
    rows: filled.filter(({ room }) => room),
  });

  const classes = groups.map((from) => toListClass({ answers, existing, from, grades, place }));
  const keyOf = new Map(groups.flatMap(({ name, rows: own }) => own.map((row) => [row, name])));
  const firstNames = new Set(filled.flatMap(({ name }) => findFirstName(name) ?? []));

  // What one of their classes calls them answers for another that has only what they made up.
  const nameOf = new Map(
    filled
      .filter((row) => isName(row))
      .toReversed()
      .map(({ account, name }) => [account, name]),
  );

  const lines = filled.map((row, index) => {
    const id = toRowId(index);
    const answer = answers.rows[id];
    const text = answer?.name ?? (isName(row) ? row.name : nameOf.get(row.account));

    const name = text
      ? readPersonName({ firstNames, language: getListLanguage(place), text })
      : null;

    return { id, isLeftOut: answer?.skip === true, name, row };
  });

  const doubts = lines.flatMap(({ id, isLeftOut, name, row }): RowDoubt[] =>
    isLeftOut || name
      ? []
      : [
          {
            id,
            name: row.name,
            problem: "name",
            row: row.line,
            sheet: row.room || null,
            value: row.name,
          },
        ],
  );

  // One account is one student, in however many classes and whatever each calls them.
  const accounts = Map.groupBy(
    lines.filter(({ isLeftOut, name }) => name && !isLeftOut),
    ({ row }) => row.account,
  );

  const placed = [...accounts.values()].flatMap((own) => {
    const name = own[0]?.name;
    const classKeys = [...new Set(own.flatMap(({ row }) => keyOf.get(row) ?? []))];
    const ids = own.map(({ id }) => id);

    return name
      ? [
          {
            adults: [],
            classKeys,
            classes: [],
            inClasses: classKeys.map((key) => ({ grade: null, key })),
            staff: null,
            student: {
              ...name,
              birthDate: null,
              contacts: [],
              emails: [],
              homeAddress: null,
              id: ids[0] ?? "",
              languages: [],
              numbers: [],
              rollNumber: null,
              rows: ids,
              unsaid: [],
            },
            teacher: "",
          },
        ]
      : [];
  });

  const list = settlePeople({
    answers,
    existing,
    judge: judgeWith({
      classes,
      existing,
      listed: placed.map(({ classKeys, student }) => ({ ...student, classKeys })),
    }),
    place,
    read: {
      classes,
      doubts: { language: false, pair: null, rows: doubts, sharedName: null },
      left: 0,
      leftOut: [],
      rows: placed,
      unreadPhones: [],
    },
  });

  return { groups, list };
}
