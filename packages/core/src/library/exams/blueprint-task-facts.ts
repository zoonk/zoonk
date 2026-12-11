import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { normalizeString } from "@zoonk/utils/string";
import { type FactEntry, type FactSource, toFacts } from "./blueprint-fact-claims";
import { type Passage, keepFound, toPartPassages, uniquePassages } from "./blueprint-passages";
import { writtenRuleFacts } from "./blueprint-written-facts";

type Section = NonNullable<BlueprintExtraction["mock"]>["sections"][number];
type Task = Section["tasks"][number];

function namePart({ task, taskIndex }: { task: Task; taskIndex: number }): string {
  const own = task.passages[0];
  return own ? `the recording part quoted as "${own.passage}"` : `recording part ${taskIndex + 1}`;
}

/** Formats a written test's answers can take; a matching format may quote a line its task cut short. */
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

  return `Subject group "${label}"`;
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

    const subjects = (task.subjects ?? []).map((label) =>
      nameTaskSubject({ label, subjects: extraction.subjects }),
    );

    const own = uniquePassages([...task.passages, ...passages, ...formatPassages]);

    const facts = toFacts({
      claims: [
        isListening
          ? { id: taskId, statement: `${part} has ${task.count} questions` }
          : {
              id: taskId,
              // A description often repeats its count ("Duas questões…"), which "2 ×" would double.
              statement: `${name} asks for ${task.count} ${task.count === 1 ? "answer" : "answers"} like this: ${task.description}`,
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
          statement: `${task.description} has a maximum of ${task.lines} lines per answer`,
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

    // The lines that name each label back it ("Prova objetiva (P2) | Conhecimentos complementares").
    const subjectFacts = toFacts({
      claims: [
        subjects.length > 0 && {
          id: `${taskId}.subjects`,
          statement: `${subjects.join("; ")}: the written task "${task.description}" asks about ${subjects.length === 1 ? "it" : "them"}`,
        },
      ],
      documents,
      passages: uniquePassages([
        ...own,
        ...(task.subjects ?? []).flatMap((label) =>
          toPartPassages({ found, name: label, own: [] }),
        ),
      ]),
    });

    return [...facts, ...subjectFacts, ...writtenRuleFacts({ documents, id: taskId, task })];
  });
}
