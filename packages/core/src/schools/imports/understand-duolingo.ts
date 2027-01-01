import { type Place } from "../places/find-place";
import { isForGrownUps } from "../places/grown-ups";
import { type GradeName, listGradeNames, readGrades } from "../places/read-grades";
import { type Person } from "./compare-people";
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

/**
 * One account is one student, in however many classes. And whoever the school has in this class by this very name is
 * that student, as is the only one of that name in the class's grade: a language is often a class beside their own.
 */
function judgeWith({
  accounts,
  classes,
  existing,
}: {
  accounts: ReadonlyMap<string, number>;
  classes: readonly ListClass[];
  existing: ExistingPeople;
}): Judge {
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
    if (first.isHere === second.isHere) {
      const account = accounts.get(first.person.id);
      return !first.isHere && account === accounts.get(second.person.id) ? "same" : null;
    }

    if (first.fullName !== second.fullName) {
      return null;
    }

    const [here, listed] = first.isHere ? [first, second] : [second, first];
    const isInClass = listed.person.classKeys.some((key) => here.person.classKeys.includes(key));

    if (isInClass) {
      return "same";
    }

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

  const groups = listDuolingoClasses(filled.filter(({ room }) => room));
  const classes = groups.map((from) => toListClass({ answers, existing, from, grades, place }));
  const keyOf = new Map(groups.flatMap(({ name, rows: own }) => own.map((row) => [row, name])));
  const firstNames = new Set(filled.flatMap(({ name }) => findFirstName(name) ?? []));

  const lines = filled.map((row, index) => {
    const id = toRowId(index);
    const answer = answers.rows[id];
    const text = answer?.name ?? row.name;

    const name =
      answer?.name || isName(row)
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

  const placed = lines.flatMap(({ id, isLeftOut, name, row }) => {
    const key = keyOf.get(row);

    return name && !isLeftOut
      ? [
          {
            adults: [],
            classKeys: key ? [key] : [],
            classes: [],
            inClasses: key ? [{ grade: null, key }] : [],
            staff: null,
            student: {
              ...name,
              birthDate: null,
              contacts: [],
              emails: [],
              homeAddress: null,
              id,
              languages: [],
              numbers: [],
              rollNumber: null,
              rows: [id],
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
      accounts: new Map(rows.map(({ account }, index) => [toRowId(index), account])),
      classes,
      existing,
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
