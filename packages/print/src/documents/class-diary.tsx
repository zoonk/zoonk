import { CodeKey, type Codes } from "../code-key";
import { type DocumentProps, PrintDocument } from "../print-document";
import { PrintText } from "../print-text";
import { type School, SchoolHeader } from "../school-header";

/** A month of weekdays, or what fits beside the names with room for a code of two letters. */
const MOST_TIMES = 23;
const MOST_COLUMNS = 7;
/** Levels are words, such as "Satisfactory", which a column for a number is too narrow for. */
const MOST_COLUMNS_OF_WORDS = 4;
const WORD = /\p{L}{5}/u;

type Named = { name: string; number: number | null };

type Month = {
  name: string;
  rows: (Named & {
    /** One for each time, in the same order. Empty where nobody recorded it. */
    cells: string[];
    missed: number;
    /** Of the whole term, beside its last month. */
    missedInTerm: number | null;
  })[];
  times: {
    day: string;
    /** Which time of its day it is, when there are several. */
    nth: number | null;
  }[];
};

type Marks = {
  columns: { title: string; weight: string | null }[];
  comments: { name: string; text: string }[];
  /** What each habit's letter stands for. */
  legend: Codes;
  rows: (Named & { cells: string[]; result: string })[];
  subject: string;
};

type Taught = {
  day: string;
  /** Empty for a class nobody wrote about, whose line is left to write on. */
  items: { code: string | null; title: string }[];
  note: string | null;
  /** Null where the whole document is about one. */
  subject: string | null;
};

type DiaryWords = Record<
  "absences" | "attendance" | "marks" | "result" | "subject" | "taught",
  string
>;

type ClassDiaryProps = DocumentProps & {
  /** What the law has whoever signs it state. */
  certifies: string | null;
  /** The lines the licenses of the official texts in it ask for. */
  credits: string[];
  details: string[];
  /** What each code in the squares means. */
  legend: Codes;
  marks: Marks[];
  months: Month[];
  school: School;
  signatures: string[];
  subjects: string;
  taught: Taught[];
  term: string;
  title: string;
  words: DiaryWords;
};

type Piece = { from: number; isLast: boolean; to: number };

/** Columns that don't fit the paper go on in another table, in pieces of about one size. */
function cutColumns(count: number, most: number): Piece[] {
  const pieces = Math.max(1, Math.ceil(count / most));

  return Array.from({ length: pieces }, (_, index) => ({
    from: Math.round((index * count) / pieces),
    isLast: index === pieces - 1,
    to: Math.round(((index + 1) * count) / pieces),
  }));
}

function countMostColumns({ rows }: Pick<Marks, "rows">): number {
  const hasWords = rows.some(({ cells, result }) =>
    [...cells, result].some((said) => WORD.test(said)),
  );

  return hasWords ? MOST_COLUMNS_OF_WORDS : MOST_COLUMNS;
}

function StudentHead({ name, number }: Named) {
  return (
    <th scope="row">
      {number !== null && <span data-slot="diary-number">{number}</span>}
      {name}
    </th>
  );
}

function MonthTable({
  month: { name, rows, times },
  piece: { from, isLast, to },
  term,
  words,
}: {
  month: Month;
  piece: Piece;
  term: string;
  words: DiaryWords;
}) {
  const shown = times.slice(from, to);
  const hasSeveral = times.some(({ nth }) => nth !== null);
  const hasTerm = isLast && rows.some(({ missedInTerm }) => missedInTerm !== null);

  return (
    <table data-slot="diary-month">
      <thead>
        <tr>
          <th scope="col">{name}</th>
          {shown.map(({ day, nth }) => (
            <th key={`${day}:${nth}`} scope="col">
              {day}
              {hasSeveral && <small>{nth}</small>}
            </th>
          ))}
          {isLast && (
            <th data-total="" scope="col">
              {words.absences}
            </th>
          )}
          {hasTerm && (
            <th data-total="" scope="col">
              {term}
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ cells, missed, missedInTerm, ...student }) => (
          <tr key={`${student.number}:${student.name}`}>
            <StudentHead {...student} />
            {shown.map(({ day, nth }, index) => (
              <td key={`${day}:${nth}`}>{cells[from + index]}</td>
            ))}
            {isLast && <td data-total="">{missed}</td>}
            {hasTerm && <td data-total="">{missedInTerm}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TaughtTable({
  taught,
  words,
}: {
  taught: Taught[];
  words: DiaryWords & { date: string };
}) {
  const hasSubjects = taught.some(({ subject }) => subject !== null);

  return (
    <table data-slot="diary-taught">
      <thead>
        <tr>
          <th scope="col">{words.date}</th>
          {hasSubjects && <th scope="col">{words.subject}</th>}
          <th scope="col">{words.taught}</th>
        </tr>
      </thead>
      <tbody>
        {taught.map(({ day, items, note, subject }, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- Paper never reorders, and a day can have two classes.
          <tr key={index}>
            <th scope="row">{day}</th>
            {hasSubjects && <td>{subject}</td>}
            <td>
              {note}
              {items.map(({ code, title }) => (
                <p key={`${code}:${title}`}>
                  <PrintText speakMath={String} text={title} />
                  {code && <b>{code}</b>}
                </p>
              ))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MarksTable({
  marks: { columns, rows, subject },
  piece: { from, isLast, to },
  words,
}: {
  marks: Marks;
  piece: Piece;
  words: DiaryWords;
}) {
  const shown = columns.slice(from, to);
  // Until the term is closed nobody has one, and an empty column would look like something is missing.
  const hasResult = isLast && rows.some(({ result }) => result);

  return (
    <table data-slot="diary-marks">
      <thead>
        <tr>
          <th scope="col">{subject}</th>
          {shown.map((column, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- Paper never reorders, and two may share a title.
            <th key={index} scope="col">
              {column.title}
              {column.weight && <small>{column.weight}</small>}
            </th>
          ))}
          {hasResult && (
            <th data-total="" scope="col">
              {words.result}
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ cells, result, ...student }) => (
          <tr key={`${student.number}:${student.name}`}>
            <StudentHead {...student} />
            {cells.slice(from, to).map((cell, index) => (
              // oxlint-disable-next-line react/no-array-index-key -- Paper never reorders.
              <td key={index}>{cell}</td>
            ))}
            {hasResult && <td data-total="">{result}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Comments({ comments }: Pick<Marks, "comments">) {
  return comments.map(({ name, text }) => (
    <section key={name}>
      <p>
        <strong>{name}</strong>
      </p>
      <p>{text}</p>
    </section>
  ));
}

/**
 * What a teacher hands in at the end of a term: every student and every day, what was taught, the marks and
 * who signs. A table that goes on to another page says its heading again, and one too wide says its names.
 */
export function ClassDiary({
  certifies,
  credits,
  details,
  legend,
  marks,
  months,
  school,
  signatures,
  subjects,
  taught,
  term,
  title,
  words,
  ...document
}: Omit<ClassDiaryProps, "words"> & { words: DiaryWords & { date: string } }) {
  return (
    <PrintDocument
      {...document}
      footer={[title, subjects, ...details, school.name].join(" · ")}
      kind="class-diary"
    >
      <SchoolHeader details={[title, ...details]} school={school} />
      <h1>{subjects}</h1>
      {months.length > 0 && <h2>{words.attendance}</h2>}
      {months.flatMap((month) =>
        cutColumns(month.times.length, MOST_TIMES).map((piece) => (
          <MonthTable
            key={`${month.name}:${piece.from}`}
            month={month}
            piece={piece}
            term={term}
            words={words}
          />
        )),
      )}
      <CodeKey codes={legend} />
      {taught.length > 0 && (
        <>
          <h2>{words.taught}</h2>
          <TaughtTable taught={taught} words={words} />
        </>
      )}
      {marks.length > 0 && <h2>{words.marks}</h2>}
      {marks.map((own) => (
        <div data-slot="diary-subject" key={own.subject}>
          {own.rows.length > 0 &&
            cutColumns(own.columns.length, countMostColumns(own)).map((piece) => (
              <MarksTable key={piece.from} marks={own} piece={piece} words={words} />
            ))}
          <CodeKey codes={own.legend} />
          <Comments comments={own.comments} />
        </div>
      ))}
      {credits.map((credit) => (
        <p data-slot="diary-credit" key={credit}>
          {credit}
        </p>
      ))}
      <div data-slot="diary-end">
        {certifies && <p data-slot="note">{certifies}</p>}
        <p data-slot="signatures">
          {signatures.map((signature) => (
            <span key={signature}>{signature}</span>
          ))}
        </p>
      </div>
    </PrintDocument>
  );
}
