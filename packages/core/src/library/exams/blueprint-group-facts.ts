import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { normalizeString } from "@zoonk/utils/string";
import { type FactEntry, toFacts } from "./blueprint-fact-claims";
import {
  type ExtractionDocument,
  type Passage,
  toPartPassages,
  uniquePassages,
} from "./blueprint-passages";
import { WORD_PATTERN, normalizeText } from "./passage-check";

type Subject = BlueprintExtraction["subjects"][number];

export function namesEither(first: string, second: string): boolean {
  const [one, other] = [normalizeString(first), normalizeString(second)];
  return one.length > 0 && other.length > 0 && (one.includes(other) || other.includes(one));
}

const PART_CODE = /\s*\([^()]*\)\s*$/u;
const NUMBERING = /^\d+$/u;
const MIN_LINE_QUOTE = 8;

/** A group's label without the code of the test that asks about it: "Conhecimentos específicos (P2)". */
export function withoutPartCode(label: string): string {
  return label.replace(PART_CODE, "").trim();
}

function toHeadingWords(label: string): string {
  return (normalizeText(withoutPartCode(label)).match(WORD_PATTERN) ?? []).join(" ");
}

/** A line that is only the label's words, maybe numbered ("15.2.4 CONHECIMENTOS ESPECÍFICOS"). */
function readHeading({ headings, line }: { headings: ReadonlySet<string>; line: string }) {
  const words = normalizeText(line).match(WORD_PATTERN) ?? [];
  const firstWord = words.findIndex((word) => !NUMBERING.test(word));
  const heading = firstWord === -1 ? "" : words.slice(firstWord).join(" ");
  return headings.has(heading) ? heading : null;
}

function findLineIndexes({ lines, passage }: { lines: readonly string[]; passage: string }) {
  const quote = normalizeText(passage.split(/…|\n/u).findLast((piece) => piece.trim()) ?? "");

  return quote.length < MIN_LINE_QUOTE
    ? []
    : lines.flatMap((line, index) => (normalizeText(line).includes(quote) ? [index] : []));
}

/**
 * A syllabus lists a part's subjects under its heading, which a subject's own lines can leave out:
 * the nearest heading above them that names any of the reading's groups, when it's this one.
 */
function findGroupHeadings({
  documents,
  extraction,
  group,
  passages,
}: {
  documents: ExtractionDocument[];
  extraction: BlueprintExtraction;
  group: string;
  passages: Passage[];
}): Passage[] {
  const wanted = toHeadingWords(group);

  const headings = new Set(
    extraction.subjects
      .flatMap((subject) => [subject.group ?? "", ...(subject.otherGroups ?? [])])
      .map((label) => toHeadingWords(label))
      .filter(Boolean),
  );

  return uniquePassages(
    passages.flatMap(({ document, passage }) => {
      const lines = documents[document - 1]?.text?.split("\n") ?? [];

      return findLineIndexes({ lines, passage }).flatMap((index) => {
        const above = lines
          .slice(0, index)
          .findLastIndex((line) => readHeading({ headings, line }));

        const line = lines[above];

        return line && readHeading({ headings, line }) === wanted
          ? [{ document, passage: line }]
          : [];
      });
    }),
  );
}

function describeGroup({ group, name, subject }: { group: string; name: string; subject: string }) {
  return namesEither(group, subject) ? `${name} is "${group}"` : `${name} is part of "${group}"`;
}

export function groupFacts({
  documents,
  extraction,
  found,
  id,
  name,
  passages,
  subject,
}: {
  documents: ExtractionDocument[];
  extraction: BlueprintExtraction;
  found: Passage[];
  id: string;
  name: string;
  passages: Passage[];
  subject: Subject;
}): FactEntry[] {
  return [
    ...(subject.group ? [{ group: subject.group, id: `${id}.group` }] : []),
    ...(subject.otherGroups ?? []).map((group, other) => ({
      group,
      id: `${id}.otherGroups.${other}`,
    })),
  ].flatMap((group) =>
    toFacts({
      claims: [
        {
          id: group.id,
          statement: describeGroup({ group: group.group, name, subject: subject.name }),
        },
      ],
      documents,
      passages: toPartPassages({
        found,
        name: group.group,
        own: [
          ...findGroupHeadings({
            documents,
            extraction,
            group: group.group,
            passages: subject.passages,
          }),
          ...passages,
        ],
      }),
    }),
  );
}
