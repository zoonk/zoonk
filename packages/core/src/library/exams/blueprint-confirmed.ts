import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { normalizeString } from "@zoonk/utils/string";
import { toFewest } from "./blueprint-choices";
import { type ExamEdition, type ExamStructure } from "./blueprint-contract";
import { type FactEntry } from "./blueprint-fact-claims";
import { type ExtractionDocument, toClaimSource } from "./blueprint-passages";
import { findTaskSubjects } from "./written-task-subjects";

type StoredSubject = Pick<
  ExamStructure["subjects"][number],
  "choiceGroup" | "group" | "name" | "onlyFor" | "partOf" | "questions" | "weight"
>;

/** The subjects and choices the stored reading of a notice holds, with the documents it read them from. */
export type ConfirmedReading = {
  /** Absent when the stored reading didn't record its annexes, so nothing says they're unchanged. */
  annexHashes?: Record<string, string>;
  choiceGroups: NonNullable<ExamStructure["choiceGroups"]>;
  sourceHash: string | null;
  subjects: StoredSubject[];
  /** What each written task asks about, by its claim's id. Absent from a reading an older run had already loaded. */
  taskSubjects?: Record<string, string[]>;
};

type Extraction = BlueprintExtraction;
type Subject = Extraction["subjects"][number];
type Document = ExtractionDocument & { contentHash: string };

function toTaskSubjectsId({ index, taskIndex }: { index: number; taskIndex: number }): string {
  return `mock.sections.${index}.tasks.${taskIndex}.subjects`;
}

export function toConfirmedReading({
  edition,
  structure,
}: {
  edition: Pick<ExamEdition, "annexHashes" | "sourceHash">;
  structure: ExamStructure;
}): ConfirmedReading {
  return {
    annexHashes: edition.annexHashes,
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
    taskSubjects: Object.fromEntries(
      (structure.mock?.sections ?? []).flatMap((section, index) =>
        (section.tasks ?? []).flatMap(({ subjects }, taskIndex) =>
          subjects ? [[toTaskSubjectsId({ index, taskIndex }), subjects]] : [],
        ),
      ),
    ),
  };
}

/** A document left out since, such as another job's notice, changes nothing the others say. */
function areDocumentsUnchanged({
  confirmed,
  documents,
}: {
  confirmed: ConfirmedReading;
  documents: Document[];
}): boolean {
  const [notice, ...annexes] = documents;
  const { annexHashes } = confirmed;

  return (
    annexHashes !== undefined &&
    notice?.contentHash === confirmed.sourceHash &&
    annexes.every((doc) => annexHashes[doc.sourceId] === doc.contentHash)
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

/** How many options of the choice each candidate takes: 1 for a choice no count names. */
function countOf({
  choiceGroups,
  name,
}: {
  choiceGroups: { name: string; take: number }[];
  name?: string | null;
}) {
  return name ? (choiceGroups.find((group) => group.name === name)?.take ?? 1) : null;
}

/**
 * The same subject as stored: an option of the same choice taking as many, or compulsory in both,
 * and quoted by its own passage, never only by its choice's lines.
 */
function isSameSubject({
  confirmed,
  documents,
  extraction,
  stored,
  subject,
}: {
  confirmed: ConfirmedReading;
  documents: Document[];
  extraction: Extraction;
  stored: StoredSubject;
  subject: Subject;
}): boolean {
  return (
    (subject.choiceGroup ?? null) === (stored.choiceGroup ?? null) &&
    countOf({ choiceGroups: extraction.choiceGroups, name: subject.choiceGroup }) ===
      countOf({ choiceGroups: confirmed.choiceGroups, name: stored.choiceGroup }) &&
    toClaimSource({ documents, passages: subject.passages }).found
  );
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

/** A written task on the same subjects as the stored one in its place, such as each candidate's own specialty. */
function taskIds({ extraction, stored }: { extraction: Extraction; stored: ConfirmedReading }) {
  return (extraction.mock?.sections ?? []).flatMap((section, index) =>
    section.tasks.flatMap((task, taskIndex) => {
      const read = findTaskSubjects({
        names: task.subjects ?? [],
        subjects: extraction.subjects,
      }).map(({ name }) => name);

      const id = toTaskSubjectsId({ index, taskIndex });

      return read.length > 0 && isSameList(stored.taskSubjects?.[id], read) ? [id] : [];
    }),
  );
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
  if (!confirmed || !areDocumentsUnchanged({ confirmed, documents })) {
    return new Set();
  }

  const byName = new Map(
    confirmed.subjects.map((subject) => [normalizeString(subject.name), subject]),
  );

  const subjects = extraction.subjects.flatMap((subject, index) => {
    const stored = byName.get(normalizeString(subject.name));

    return stored && isSameSubject({ confirmed, documents, extraction, stored, subject })
      ? subjectIds({ id: `subjects.${index}`, stored, subject })
      : [];
  });

  return new Set([
    ...subjects,
    ...choiceIds({ extraction, stored: confirmed }),
    ...taskIds({ extraction, stored: confirmed }),
  ]);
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
