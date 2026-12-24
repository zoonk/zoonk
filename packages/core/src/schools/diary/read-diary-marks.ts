import "server-only";
import { findColumnScale, findScale } from "../marks/book-cell";
import { type Contribution } from "../marks/closed-term";
import { type MarkBook } from "../marks/read-mark-book";
import { findLetter, toLetterKey } from "../places/level-letters";
import { type Scale } from "../places/place-schema";
import { type MarkValue, isMarked, showMark, toNumber } from "../places/scale-values";
import { type DiaryDocument } from "./diary-schema";
import { type DiaryStudent } from "./read-diary-attendance";

const DOESNT_COUNT = "–";

/** A term's result, which is a number on any scale: a level's own value where the marks are levels. */
function sayResult({
  language,
  scale,
  value,
}: {
  language: string;
  scale: Scale | null;
  value: number | null;
}): string {
  if (!isMarked(scale) || value === null) {
    return "";
  }

  const { label, number } = showMark({ language, scale, value });
  return [number, label].filter(Boolean).join(" ");
}

/** One mark as it was given: a number, or a level's key. */
function sayMark({
  scale,
  value,
  ...asked
}: {
  language: string;
  scale: Scale | null;
  value: MarkValue;
}): string {
  return isMarked(scale) && value !== null
    ? sayResult({ ...asked, scale, value: toNumber({ scale, value }) })
    : "";
}

function sayPart({
  language,
  part,
  scale,
}: {
  language: string;
  part: Contribution | undefined;
  scale: Scale | null;
}): string {
  if (!part || part.cell.state === "excused") {
    return DOESNT_COUNT;
  }

  const { value } = part.cell;

  return part.kind === "habit"
    ? (findLetter({ language, scale, value })?.letter ?? "")
    : sayMark({ language, scale, value });
}

/**
 * A term's marks in one subject. Each student's come from what their term is made of, so a closed one reads
 * as it was closed, whatever its columns are called now and whichever class a mark is from.
 */
export function toDiaryMarks({
  book,
  classSubjectId,
  language,
  students,
  termKey,
}: {
  book: MarkBook;
  classSubjectId: string;
  language: string;
  students: readonly (DiaryStudent & { personId: string })[];
  termKey: string;
}): DiaryDocument["marks"][number] | null {
  const { columns, rules, subjects, termOf } = book;
  const subjectKey = subjects.find(({ id }) => id === classSubjectId)?.key ?? "";

  const terms = students.map((student) => ({
    student,
    term: termOf(student.personId, { subjectKey, termKey }),
  }));

  const order = new Map(columns.map(({ id }, index) => [id, index]));
  const placeOf = (id: string) => order.get(id) ?? -1;

  const listed = [
    ...new Map(
      terms
        .flatMap(({ term }) => term.parts)
        .map(({ columnId, title, weight }) => [columnId, { id: columnId, title, weight }]),
    ).values(),
  ].toSorted((a, b) => placeOf(a.id) - placeOf(b.id));

  const comments = terms.flatMap(
    ({ student: { enrollmentId, name }, term: { comment, gradeKey } }) =>
      comment && !isMarked(findScale(rules, { gradeKey }))
        ? [{ enrollmentId, name, text: comment }]
        : [],
  );

  const marked = terms.filter(
    ({ term }) => term.parts.length > 0 || isMarked(findScale(rules, term)),
  );

  const habitGrades = new Set(
    marked.flatMap(({ term: { gradeKey, parts } }) =>
      parts.some(({ kind }) => kind === "habit") ? [gradeKey] : [],
    ),
  );

  const hasResult = marked.some(({ term: { value } }) => value !== null);

  if (comments.length === 0 && listed.length === 0 && !hasResult) {
    return null;
  }

  return {
    classSubjectId,
    columns: listed,
    comments,
    legend: toLetterKey(
      [...habitGrades].map((gradeKey) => findColumnScale(rules, { gradeKey }, "habit")),
      language,
    ),
    rows: marked.map(({ student: { enrollmentId, name, number }, term }) => ({
      cells: listed.map(({ id }) => {
        const part = term.parts.find(({ columnId }) => columnId === id);

        return sayPart({
          language,
          part,
          scale: part ? findColumnScale(rules, term, part.kind) : null,
        });
      }),
      enrollmentId,
      name,
      number,
      result:
        term.closedAt !== null || term.where === "brought"
          ? sayResult({ language, scale: findScale(rules, term), value: term.value })
          : "",
    })),
  };
}
