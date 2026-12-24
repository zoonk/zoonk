import "server-only";
import { findColumnScale, findScale } from "../marks/book-cell";
import { type Cell } from "../marks/cell";
import { type MarkBook } from "../marks/read-mark-book";
import { type Scale } from "../places/place-schema";
import { isMarked, showMark, toNumber } from "../places/scale-values";
import { type DiaryDocument } from "./diary-schema";
import { type DiaryStudent } from "./read-diary-attendance";

const DOESNT_COUNT = "–";

function sayMark({
  language,
  scale,
  value,
}: {
  language: string;
  scale: Scale | null;
  value: number | string | null;
}): string {
  if (!isMarked(scale) || value === null) {
    return "";
  }

  const { label, number } = showMark({ language, scale, value: toNumber({ scale, value }) });
  return [number, label].filter(Boolean).join(" ");
}

function sayCell({
  cell,
  language,
  scale,
}: {
  cell: Cell | null;
  language: string;
  scale: Scale | null;
}) {
  return cell && cell.state !== "excused"
    ? sayMark({ language, scale, value: cell.value })
    : DOESNT_COUNT;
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

  const hasResult = marked.some(({ term: { value } }) => value !== null);

  if (comments.length === 0 && listed.length === 0 && !hasResult) {
    return null;
  }

  return {
    classSubjectId,
    columns: listed,
    comments,
    rows: marked.map(({ student: { enrollmentId, name, number }, term }) => ({
      cells: listed.map(({ id }) => {
        const part = term.parts.find(({ columnId }) => columnId === id);

        return sayCell({
          cell: part?.cell ?? null,
          language,
          scale: part ? findColumnScale(rules, term, part.kind) : null,
        });
      }),
      enrollmentId,
      name,
      number,
      result:
        term.closedAt !== null || term.where === "brought"
          ? sayMark({ language, scale: findScale(rules, term), value: term.value })
          : "",
    })),
  };
}
