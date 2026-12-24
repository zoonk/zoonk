import { readName } from "../places/read-name";
import { type DiaryDocument, type DiaryFacts } from "./diary-schema";

const NOT_IN_CLASS = "–";

/** One document of a class diary, in the shape `@zoonk/print` draws. */
export type DiaryContent = {
  /** What the law has whoever signs it state. */
  certifies: string | null;
  credits: string[];
  details: string[];
  /** What each code in the squares means. */
  legend: { code: string; label: string }[];
  marks: {
    columns: { title: string; weight: string | null }[];
    comments: { name: string; text: string }[];
    legend: { code: string; label: string }[];
    rows: { cells: string[]; name: string; number: number | null; result: string }[];
    subject: string;
  }[];
  months: {
    name: string;
    rows: {
      cells: string[];
      missed: number;
      /** Of the whole term, beside its last month. */
      missedInTerm: number | null;
      name: string;
      number: number | null;
    }[];
    times: { day: string; nth: number | null }[];
  }[];
  signatures: string[];
  subjects: string;
  taught: {
    day: string;
    items: { code: string | null; title: string }[];
    note: string | null;
    subject: string | null;
  }[];
  term: string;
  title: string;
  words: {
    absences: string;
    attendance: string;
    date: string;
    marks: string;
    result: string;
    subject: string;
    taught: string;
  };
};

type Months = DiaryDocument["months"];

function toMonths({
  language,
  months,
}: {
  language: string;
  months: Months;
}): DiaryContent["months"] {
  const nameMonth = new Intl.DateTimeFormat(language, {
    month: "long",
    timeZone: "UTC",
    year: "numeric",
  });

  const inTerm = new Map<string, number>();

  for (const { enrollmentId, missed } of months.flatMap(({ rows }) => rows)) {
    inTerm.set(enrollmentId, (inTerm.get(enrollmentId) ?? 0) + missed);
  }

  return months.map(({ month, rows, times }) => {
    const isLast = month === months.at(-1)?.month && months.length > 1;

    return {
      name: nameMonth.format(new Date(`${month}-01T00:00:00Z`)),
      rows: rows.map(({ cells, enrollmentId, missed, name, number }) => ({
        cells,
        missed,
        missedInTerm: isLast ? (inTerm.get(enrollmentId) ?? 0) : null,
        name,
        number,
      })),
      times: times.map(({ day, nth }) => ({
        day: String(Number(day.slice("YYYY-MM-".length))),
        nth,
      })),
    };
  });
}

/** Only the codes on this paper, since a place may have thirty. */
function toLegend({
  document: { months },
  facts: { asks, codes, language, languages, words },
}: {
  document: DiaryDocument;
  facts: DiaryFacts;
}): DiaryContent["legend"] {
  const cells = new Set(months.flatMap(({ rows }) => rows.flatMap((row) => row.cells)));
  const here = asks.here.filter((mark) => cells.has(mark));

  const legend = [
    ...(here.length > 0 ? [{ code: here.join(" "), label: words.here }] : []),
    ...codes
      .filter(({ short }) => cells.has(short) && short !== NOT_IN_CLASS)
      .map(({ label, short }) => ({
        code: short,
        label: readName({ language, languages, name: label }),
      })),
    ...(cells.has(NOT_IN_CLASS) ? [{ code: NOT_IN_CLASS, label: words.notInClass }] : []),
  ];

  return legend;
}

/** Turns one document's facts into the paper: everything in the school's language, by its place's words. */
export function toDiary({
  document,
  facts,
}: {
  document: DiaryDocument;
  facts: DiaryFacts;
}): DiaryContent {
  const {
    asks,
    className,
    credits,
    gradeNames,
    language,
    languages,
    subjects,
    terms,
    words,
    yearName,
  } = facts;

  const name = (localized: Record<string, string>) =>
    readName({ language, languages, name: localized });

  const nameSubject = (id: string) => name(subjects.find((one) => one.id === id)?.name ?? {});

  const formatDay = new Intl.DateTimeFormat(language, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    weekday: "short",
  });

  const isAboutOne = document.classSubjectIds.length === 1;
  const term = name(terms.find(({ key }) => key === document.termKey)?.name ?? {});

  const teacher = document.teachers.length > 0 ? document.teachers.join(", ") : null;

  const signers = {
    principal: words.principal,
    teacher: teacher ? `${teacher}, ${words.teacher}` : words.teacher,
  };

  return {
    // It's about the attendance, so a paper with none has nobody say it.
    certifies: asks.certifies && document.months.length > 0 ? name(asks.certifies) : null,
    credits: document.taught.length > 0 ? credits : [],
    details: [
      [...gradeNames.map((grade) => name(grade)), className].join(" · "),
      `${term}, ${yearName}`,
    ],
    legend: toLegend({ document, facts }),
    marks: document.marks.map(({ classSubjectId, columns, comments, legend, rows }) => {
      const counted = columns.filter(({ weight }) => weight > 0);
      const areEqual = counted.every(({ weight }) => weight === counted[0]?.weight);

      return {
        columns: columns.map(({ title, weight }) => ({
          title,
          weight: areEqual || weight === 0 ? null : `× ${weight.toLocaleString(language)}`,
        })),
        comments: comments.map(({ name: student, text }) => ({ name: student, text })),
        legend,
        rows: rows.map(({ cells, name: student, number, result }) => ({
          cells,
          name: student,
          number,
          result,
        })),
        subject: nameSubject(classSubjectId),
      };
    }),
    months: toMonths({ language, months: document.months }),
    signatures: [...asks.signs.map((signer) => signers[signer]), words.date],
    subjects: document.classSubjectIds.map((id) => nameSubject(id)).join(", "),
    taught: document.taught.map(({ classSubjectId, day, isSkipped, items }) => ({
      day: formatDay.format(new Date(`${day}T00:00:00Z`)),
      items: items.map(({ code, title }) => ({ code: title === code ? null : code, title })),
      note: isSkipped ? words.noClass : null,
      subject: isAboutOne ? null : classSubjectId && nameSubject(classSubjectId),
    })),
    term,
    title: words.diary,
    words: {
      absences: words.absences,
      attendance: words.attendance,
      date: words.date,
      marks: words.marks,
      result: words.result,
      subject: words.subject,
      taught: words.taught,
    },
  };
}
