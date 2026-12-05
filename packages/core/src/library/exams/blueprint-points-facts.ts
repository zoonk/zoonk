import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { normalizeString } from "@zoonk/utils/string";
import { FORMAT_WORDS, type FactEntry, describePoints, toFacts } from "./blueprint-fact-claims";
import {
  type ExtractionDocument,
  type Passage,
  toPartPassages,
  uniquePassages,
} from "./blueprint-passages";

type Scoring = NonNullable<BlueprintExtraction["mock"]>["scoring"];
type MarkingRow = Scoring["marking"][number];
type FinalShare = Scoring["finalShares"][number];
type Minimum = { unit: "percent" | "points"; value: number };

const PERCENT_TENTHS = 1000;

function describeSelection(row: MarkingRow): string {
  if (row.format !== "multipleChoice" || row.select === null) {
    return "";
  }

  return row.select === 1 ? ", single choice" : `, select ${row.select}`;
}

function describeRowScope(row: MarkingRow): string {
  const part = row.part ? `"${row.part}"` : "the whole exam";
  return row.format ? `${part} (${FORMAT_WORDS[row.format]}${describeSelection(row)})` : part;
}

function describePenalty(row: MarkingRow & { wrongPoints: number }): string {
  if (row.wrongPoints === 0) {
    return "a wrong answer costs no points";
  }

  return `each wrong answer takes away exactly ${describePoints(row.wrongPoints)}`;
}

type PointsSource = { documents: ExtractionDocument[]; found: Passage[]; scoring: Scoring };

/** A row overlapping another (same part; same format and selection, or one for every format) covers only some questions. */
export function isPartialRow({ row, rows }: { row: MarkingRow; rows: readonly MarkingRow[] }) {
  const part = normalizeString(row.part ?? "");

  return rows.some(
    (other) =>
      other !== row &&
      normalizeString(other.part ?? "") === part &&
      (other.format === null ||
        row.format === null ||
        (other.format === row.format && other.select === row.select)),
  );
}

function markingFacts({ documents, found, scoring }: PointsSource): FactEntry[] {
  return scoring.marking.flatMap((row, index) => {
    const id = `mock.scoring.marking.${index}`;
    const scope = describeRowScope(row);
    // The check reads "a right answer" as every one in the scope.
    const answer = isPartialRow({ row, rows: scoring.marking })
      ? "a right answer to some of its questions"
      : "a right answer";

    return toFacts({
      claims: [
        { id, statement: `In ${scope}, ${answer} earns ${describePoints(row.points)}` },
        row.questions !== null && {
          id: `${id}.questions`,
          statement: `In ${scope}, ${row.questions} questions are worth ${describePoints(row.points)} each`,
        },
        row.wrongPoints !== null && {
          id: `${id}.wrongPoints`,
          statement: `In ${scope}, ${describePenalty({ ...row, wrongPoints: row.wrongPoints })}`,
        },
      ],
      documents,
      passages: row.part
        ? toPartPassages({ found, name: row.part, own: row.passages })
        : row.passages,
    });
  });
}

function describeMinimum({ minimum, part }: { minimum: Minimum; part: string }): string {
  const least =
    minimum.unit === "percent"
      ? `${minimum.value}% of the points of`
      : `${describePoints(minimum.value)} in`;

  return `Any candidate who scores less than ${least} ${part} is eliminated`;
}

function partFacts({ documents, found, scoring }: PointsSource): FactEntry[] {
  return scoring.parts.flatMap((part, index) => {
    const id = `mock.scoring.parts.${index}`;
    const name = `"${part.name}"`;

    return toFacts({
      claims: [
        part.questions !== null && {
          id: `${id}.questions`,
          statement: `${name} has ${part.questions} questions`,
        },
        part.maxPoints !== null && {
          id: `${id}.maxPoints`,
          statement: `${name} gives at most ${describePoints(part.maxPoints)}`,
        },
        part.minimum !== null && {
          id: `${id}.minimum`,
          statement: describeMinimum({ minimum: part.minimum, part: name }),
        },
        part.qualifying && {
          id: `${id}.qualifying`,
          statement: `${name} only has to reach its minimum: its marks don't count toward the result or the ranking`,
        },
      ],
      documents,
      passages: toPartPassages({ found, name: part.name, own: part.passages }),
    });
  });
}

function listNames(names: readonly string[]): string {
  const quoted = names.map((name) => `"${name}"`);
  const last = quoted.at(-1) ?? "";
  return quoted.length > 1 ? `${quoted.slice(0, -1).join(", ")} and ${last}` : last;
}

function describeShare({ parts, share }: FinalShare): string {
  const percent = Math.round(share * PERCENT_TENTHS) / 10;

  return parts.length > 1
    ? `${listNames(parts)}, added together, count for ${percent}% of the final score`
    : `${listNames(parts)} counts for ${percent}% of the final score`;
}

/** A term's share depends on every term's maximum, so each cites the whole formula's passages. */
function finalShareFacts({ documents, found, scoring }: PointsSource): FactEntry[] {
  const formula = scoring.finalShares.flatMap((share) => share.passages);

  return scoring.finalShares.flatMap((share, index) =>
    toFacts({
      claims: [{ id: `mock.scoring.finalShares.${index}`, statement: describeShare(share) }],
      documents,
      passages: uniquePassages(
        share.parts.flatMap((name) =>
          toPartPassages({ found, name, own: [...share.passages, ...formula] }),
        ),
      ),
    }),
  );
}

export function pointsFacts({ documents, found, scoring }: PointsSource): FactEntry[] {
  const { totalMinimum } = scoring;

  return [
    ...markingFacts({ documents, found, scoring }),
    ...partFacts({ documents, found, scoring }),
    ...finalShareFacts({ documents, found, scoring }),
    ...(totalMinimum
      ? toFacts({
          claims: [
            {
              id: "mock.scoring.totalMinimum",
              statement: describeMinimum({
                minimum: totalMinimum,
                part: "the objective tests that count, added together,",
              }),
            },
          ],
          documents,
          passages: totalMinimum.passages,
        })
      : []),
  ];
}
