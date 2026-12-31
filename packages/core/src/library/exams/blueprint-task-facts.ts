import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { normalizeString } from "@zoonk/utils/string";
import { type FactEntry, type FactSource, toFacts } from "./blueprint-fact-claims";
import { withoutPartCode } from "./blueprint-group-facts";
import {
  type Passage,
  keepFound,
  toPartPassages,
  toTableRows,
  uniquePassages,
} from "./blueprint-passages";
import { writtenRuleFacts } from "./blueprint-written-facts";
import { findTaskSubjects } from "./written-task-subjects";

type Section = NonNullable<BlueprintExtraction["mock"]>["sections"][number];
type Task = Section["tasks"][number];

function namePart({ task, taskIndex }: { task: Task; taskIndex: number }): string {
  const own = task.passages[0];
  return own ? `the recording part quoted as "${own.passage}"` : `recording part ${taskIndex + 1}`;
}

const LEADING_CELL_MARKS = /^[\s|]+/u;
const WORD_START = /^[\p{L}\p{N}]/u;

/**
 * Tasks a plan describes alike would each claim "1 answer like this", which the check reads as the
 * exam's only such task, so each is named by its label. Only a label that starts the task's own line
 * or row counts: readings invent labels, and a row's other cells hold numbers too.
 */
function nameQuotedTask(task: Task): string {
  const label = task.officialIdentifier?.trim();

  const rows = (task.passages[0]?.passage ?? "")
    .split("…")
    .map((row) => row.replace(LEADING_CELL_MARKS, ""));

  const startsRow = (part: string) =>
    rows.some((row) => row.startsWith(part) && !WORD_START.test(row.slice(part.length)));

  return label && label.split(",").every((part) => part.trim() && startsRow(part.trim()))
    ? ` (task "${label}")`
    : "";
}

const WRITTEN_FORMATS = new Set<BlueprintExtraction["formats"][number]["kind"]>([
  "essay",
  "numeric",
  "other",
  "shortAnswer",
]);

/** A task's own lines can stop before its points; the formats read for its test quote them whole. */
function listFormatPassages({
  extraction,
  found,
  section,
}: Pick<FactSource, "extraction" | "found"> & { section: Section }): Passage[] {
  const formats = extraction.formats.filter(
    (format) =>
      WRITTEN_FORMATS.has(format.kind) &&
      format.sections.some((part) => normalizeString(part) === normalizeString(section.name)),
  );

  return keepFound({
    found,
    passages: formats.map(({ document, passage }) => ({ document, passage })),
  });
}

/**
 * Without the part code its label can carry ("(P2)"), because the check rejects links that carry it.
 * The group's own claims check the code.
 */
function nameGroup({
  label,
  subjects,
}: {
  label: string;
  subjects: BlueprintExtraction["subjects"];
}) {
  const area = withoutPartCode(label);

  const sharesArea = subjects.some((subject) =>
    [subject.group, ...(subject.otherGroups ?? [])].some(
      (group) =>
        group &&
        normalizeString(group) !== normalizeString(label) &&
        normalizeString(withoutPartCode(group)) === normalizeString(area),
    ),
  );

  return area && !sharesArea ? area : label;
}

/**
 * The reading answers with a part's, a choice's or a discipline's own label ("Conhecimentos
 * complementares (P2)"), which the notice may word another way, so the claim names it as the part
 * it's about: the check judges the link, and the part's own claim checks its name.
 */
function nameTaskSubject({
  label,
  subjects,
}: {
  label: string;
  subjects: BlueprintExtraction["subjects"];
}): string {
  const said = normalizeString(label);

  const isLabel = (value: string | null | undefined) =>
    Boolean(value) && normalizeString(value ?? "") === said;

  if (subjects.some((subject) => isLabel(subject.name))) {
    return `Subject "${label}"`;
  }

  if (subjects.some((subject) => isLabel(subject.choiceGroup))) {
    return `Choice "${label}" (each candidate's own option)`;
  }

  return `Subject group "${nameGroup({ label, subjects })}"`;
}

/** What a label is: its own lines and those of the subjects it stands for. */
function listLabelPassages({
  extraction,
  found,
  label,
}: Pick<FactSource, "extraction" | "found"> & { label: string }): Passage[] {
  const members = findTaskSubjects({ names: [label], subjects: extraction.subjects });

  return toPartPassages({
    found,
    name: label,
    own: keepFound({ found, passages: members.flatMap((subject) => subject.passages) }),
  });
}

/**
 * Subjects that make up one whole group are claimed as that group, because the check misses them
 * named one by one. Each subject's own claim checks that it's in it.
 */
function toClaimLabels({
  labels,
  subjects,
}: {
  labels: readonly string[];
  subjects: BlueprintExtraction["subjects"];
}): readonly string[] {
  const named = findTaskSubjects({ names: labels, subjects });
  const groups = new Set(named.map((subject) => subject.group));
  const [group] = groups;

  const isWholeGroup =
    groups.size === 1 &&
    Boolean(group) &&
    labels.length > 1 &&
    named.length === labels.length &&
    subjects.filter((subject) => subject.group === group).length === named.length;

  return isWholeGroup && group ? [group] : labels;
}

export function taskFacts({
  documents,
  extraction,
  found,
  id,
  name,
  passages,
  section,
}: Pick<FactSource, "documents" | "extraction" | "found"> & {
  id: string;
  name: string;
  passages: Passage[];
  section: Section;
}): FactEntry[] {
  const isListening = section.kind === "listening";
  const formatPassages = isListening ? [] : listFormatPassages({ extraction, found, section });

  return section.tasks.flatMap((task, taskIndex) => {
    const taskId = `${id}.tasks.${taskIndex}`;
    const part = `${name}: ${namePart({ task, taskIndex })}`;

    const labels = toClaimLabels({ labels: task.subjects ?? [], subjects: extraction.subjects });

    const subjects = labels.map((label) =>
      nameTaskSubject({ label, subjects: extraction.subjects }),
    );

    const lines = uniquePassages(
      task.passages.flatMap((passage) => toTableRows({ documents, passage })),
    );

    const own = uniquePassages([...lines, ...passages, ...formatPassages]);

    const facts = toFacts({
      claims: [
        isListening
          ? { id: taskId, statement: `${part} has ${task.count} questions` }
          : {
              id: taskId,
              // A description often repeats its count ("Duas questões…"), which "2 ×" would double.
              statement: `${name} asks for ${task.count} ${task.count === 1 ? "answer" : "answers"} like this${nameQuotedTask(task)}: ${task.description}`,
            },
        isListening && {
          id: `${taskId}.description`,
          statement: `${name} has a recording part: ${task.description}`,
        },
        Boolean(task.officialIdentifier) && {
          id: `${taskId}.officialIdentifier`,
          statement: `${task.description} is identified as "${task.officialIdentifier}"`,
        },
        typeof task.lines === "number" && {
          id: `${taskId}.lines`,
          // "com 30 linhas" gives an answer 30 lines, which the check didn't read as a maximum.
          statement: `${task.description}: an answer may take up to ${task.lines} lines`,
        },
        typeof task.minLines === "number" && {
          id: `${taskId}.minLines`,
          statement: `${task.description}: the answer asked for is at least ${task.minLines} lines long`,
        },
        typeof task.maxWords === "number" && {
          id: `${taskId}.maxWords`,
          statement: `${task.description}: the answer asked for is at most ${task.maxWords} words long`,
        },
        typeof task.minWords === "number" && {
          id: `${taskId}.minWords`,
          statement: `${task.description}: the answer asked for is at least ${task.minWords} words long`,
        },
        typeof task.points === "number" && {
          id: `${taskId}.points`,
          statement: `${task.description} is worth ${task.points} points per answer`,
        },
        typeof task.handwritten === "boolean" && {
          id: `${taskId}.handwritten`,
          statement: `${task.description} ${task.handwritten ? "is handwritten" : "is explicitly not handwritten"}`,
        },
        task.plays !== null && {
          id: `${taskId}.plays`,
          statement: `${part} is played ${task.plays} time${task.plays === 1 ? "" : "s"}`,
        },
      ],
      documents,
      passages: own,
    });

    // Judged on the task's own lines and what each label is, without the timing and scoring lines.
    const subjectFacts = toFacts({
      claims: [
        subjects.length > 0 && {
          id: `${taskId}.subjects`,
          statement: `${subjects.join("; ")}: the written task "${task.description}" asks about ${subjects.length === 1 ? "it" : "them"}`,
        },
      ],
      documents,
      passages: uniquePassages([
        ...lines,
        ...labels.flatMap((label) => listLabelPassages({ extraction, found, label })),
      ]),
    });

    return [...facts, ...subjectFacts, ...writtenRuleFacts({ documents, id: taskId, task })];
  });
}
