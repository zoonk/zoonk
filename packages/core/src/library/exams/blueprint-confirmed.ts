import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { normalizeString } from "@zoonk/utils/string";
import { toFewest } from "./blueprint-choices";
import { type ExamEdition, type ExamStructure } from "./blueprint-contract";
import { type FactEntry } from "./blueprint-fact-claims";
import { type ExtractionDocument } from "./blueprint-passages";

type StoredSubject = Pick<
  ExamStructure["subjects"][number],
  "choiceGroup" | "group" | "name" | "onlyFor" | "partOf" | "questions" | "weight"
>;

/** The subjects and choices the stored reading of a notice holds, with the documents it read them from. */
export type ConfirmedReading = {
  annexHashes: Record<string, string>;
  sourceHash: string | null;
  choiceGroups: NonNullable<ExamStructure["choiceGroups"]>;
  subjects: StoredSubject[];
};

type Extraction = BlueprintExtraction;
type Subject = Extraction["subjects"][number];
type Document = ExtractionDocument & { contentHash: string };

export function toConfirmedReading({
  edition,
  structure,
}: {
  edition: Pick<ExamEdition, "annexHashes" | "sourceHash">;
  structure: ExamStructure;
}): ConfirmedReading {
  return {
    annexHashes: edition.annexHashes ?? {},
    choiceGroups: structure.choiceGroups ?? [],
    sourceHash: edition.sourceHash,
    subjects: structure.subjects.map(
      ({ choiceGroup, group, name, onlyFor, partOf, questions, weight }) => ({
        choiceGroup,
        group,
        name,
        onlyFor,
        partOf,
        questions,
        weight,
      }),
    ),
  };
}

function isSameDocuments({
  confirmed,
  documents,
}: {
  confirmed: ConfirmedReading;
  documents: Document[];
}): boolean {
  const [notice, ...annexes] = documents;

  return (
    notice?.contentHash === confirmed.sourceHash &&
    Object.keys(confirmed.annexHashes).length === annexes.length &&
    annexes.every((doc) => confirmed.annexHashes[doc.sourceId] === doc.contentHash)
  );
}

function toListKey(list: string[]): string {
  return JSON.stringify(list.map((item) => normalizeString(item)).toSorted());
}

function isSameList(first: string[] = [], second: string[] = []): boolean {
  return toListKey(first) === toListKey(second);
}

/** A value the reading states that the stored reading holds too. */
function isSame(read: unknown, stored: unknown): boolean {
  return read !== null && read === (stored ?? null);
}

function subjectIds({
  id,
  stored,
  subject,
}: {
  id: string;
  stored: StoredSubject;
  subject: Subject;
}) {
  return [
    id,
    isSame(subject.questions, stored.questions) && `${id}.questions`,
    isSame(subject.weight, stored.weight) && `${id}.weight`,
    isSame(subject.choiceGroup, stored.choiceGroup) && `${id}.choiceGroup`,
    isSame(subject.group, stored.group) && `${id}.group`,
    isSame(subject.partOf, stored.partOf) && `${id}.partOf`,
    subject.onlyFor.length > 0 && isSameList(subject.onlyFor, stored.onlyFor) && `${id}.onlyFor`,
  ].filter((claim) => claim !== false);
}

function choiceIds({ extraction, stored }: { extraction: Extraction; stored: ConfirmedReading }) {
  return extraction.choiceGroups.flatMap((group, index) => {
    const kept = stored.choiceGroups.find((other) => other.name === group.name);

    if (!kept || kept.take !== group.take || (kept.fewest ?? null) !== toFewest(group)) {
      return [];
    }

    const picks = group.fixedPicks.flatMap((pick, pickIndex) =>
      (kept.fixedPicks ?? []).some((other) => isSameList(other, pick.options))
        ? [`choiceGroups.${index}.fixedPicks.${pickIndex}`]
        : [],
    );

    return [`choiceGroups.${index}`, ...picks];
  });
}

/**
 * The claims about subjects and choices the stored reading of these same documents already holds.
 * The check refuses a different few of them each run on the same passages, so a re-read would lose
 * a module a learner studies, or its count, that nothing in the documents took away. A claim the
 * reading words differently, or a subject it no longer reads, is checked as any other.
 */
export function listConfirmedIds({
  confirmed,
  documents,
  extraction,
}: {
  confirmed: ConfirmedReading | null;
  documents: Document[];
  extraction: Extraction;
}): Set<string> {
  if (!confirmed || !isSameDocuments({ confirmed, documents })) {
    return new Set();
  }

  const byName = new Map(
    confirmed.subjects.map((subject) => [normalizeString(subject.name), subject]),
  );

  const subjects = extraction.subjects.flatMap((subject, index) => {
    const stored = byName.get(normalizeString(subject.name));
    return stored ? subjectIds({ id: `subjects.${index}`, stored, subject }) : [];
  });

  return new Set([...subjects, ...choiceIds({ extraction, stored: confirmed })]);
}

/** A confirmed claim is settled: kept once the reading's passage for it is found in the documents. */
export function settleConfirmed({
  confirmed,
  facts,
}: {
  confirmed: Set<string>;
  facts: FactEntry[];
}) {
  return facts.map((fact) => (confirmed.has(fact.id) ? { ...fact, settled: true } : fact));
}
