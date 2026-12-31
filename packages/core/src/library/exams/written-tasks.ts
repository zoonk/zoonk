import { createHash, randomUUID } from "node:crypto";
import { type z } from "zod";
import { type ExamStructure } from "./blueprint-contract";
import { type sectionTaskSchema } from "./written-grading";

type Section = NonNullable<ExamStructure["mock"]>["sections"][number];
type SectionNames = Pick<Section, "name" | "ownName">;
type Task = z.infer<typeof sectionTaskSchema>;

const LEVELS: NonNullable<Task["grading"]> = {
  criteria: [],
  language: null,
  rounding: null,
  zeroing: [],
};

export function getSectionName({ name, ownName }: SectionNames): string {
  return ownName ?? name;
}

/** The paper a written part sits in, which the notice's scoring and subjects can name instead of it. */
export function getPaperName({
  part,
  structure,
}: {
  part: string;
  structure: ExamStructure | null;
}): string {
  return structure?.mock?.sections.find(({ ownName }) => ownName === part)?.name ?? part;
}

function label(value: string) {
  return value.normalize("NFC").trim().replaceAll(/\s+/gu, " ").toLowerCase();
}

function taskIdentity(section: Pick<Section, "name">, task: Task) {
  return JSON.stringify([label(section.name), label(task.description)]);
}

function legacyKey(section: Pick<Section, "name">, task: Task) {
  const identity = task.officialIdentifier
    ? JSON.stringify([label(section.name), label(task.officialIdentifier)])
    : taskIdentity(section, task);

  return `written-${createHash("sha256").update(identity).digest("hex").slice(0, 24)}`;
}

type Entry = { section: Section; task: Task };

function entries(structure: ExamStructure | null): Entry[] {
  return (structure?.mock?.sections ?? [])
    .filter((section) => section.kind === "written")
    .flatMap((section) => (section.tasks ?? []).map((task) => ({ section, task })));
}

function sameDimensions(first: Task, second: Task): boolean {
  return (
    first.count === second.count && first.lines === second.lines && first.points === second.points
  );
}

function match(entry: Entry, candidates: Entry[]) {
  const { officialIdentifier: official } = entry.task;

  const byOfficial = official
    ? candidates.filter(
        ({ task }) => task.officialIdentifier && label(task.officialIdentifier) === label(official),
      )
    : [];

  if (byOfficial.length === 1) {
    return byOfficial;
  }

  const inSection = candidates.filter(
    ({ section }) => label(section.name) === label(entry.section.name),
  );

  const candidatesByIdentifier = inSection.filter(
    ({ task }) => !official || !task.officialIdentifier || byOfficial.length > 0,
  );

  const labeled = candidatesByIdentifier.filter(
    ({ task }) =>
      label(task.description) === label(entry.task.description) &&
      task.count === entry.task.count &&
      (task.lines === undefined ||
        entry.task.lines === undefined ||
        task.lines === entry.task.lines) &&
      (task.points === undefined ||
        entry.task.points === undefined ||
        task.points === entry.task.points),
  );

  if (labeled.length > 0) {
    return labeled;
  }

  return !official && inSection.length === entry.section.tasks?.length
    ? candidatesByIdentifier.filter(
        ({ task }) => !task.officialIdentifier && sameDimensions(task, entry.task),
      )
    : [];
}

export function withWrittenTaskKeys({
  current,
  next,
}: {
  current: ExamStructure | null;
  next: ExamStructure;
}): ExamStructure {
  const incoming = entries(next);

  if (!next.mock || incoming.length === 0) {
    return next;
  }

  const old = entries(current);

  const oldKeys = new Set(old.map(({ section, task }) => task.key ?? legacyKey(section, task)));

  const legacyCounts = Map.groupBy(incoming, ({ section, task }) => legacyKey(section, task));

  // A task carried whole from the stored mock keeps its key, which saved answers point to.
  const storedTasks = new Map(old.map(({ task }) => [task.key ?? "", JSON.stringify(task)]));
  const carried = Map.groupBy(incoming, ({ task }) => task.key ?? "");

  const keys = new Map(
    incoming.map((entry) => {
      const stored = entry.task.key;

      if (
        stored &&
        carried.get(stored)?.length === 1 &&
        storedTasks.get(stored) === JSON.stringify(entry.task)
      ) {
        return [entry.task, stored] as const;
      }

      const [prior, ...ambiguous] = match(entry, old);
      const sameIncoming = match(entry, incoming);

      const legacy = legacyKey(entry.section, entry.task);

      if (
        ambiguous.length > 0 ||
        sameIncoming.length !== 1 ||
        (prior !== undefined && match(prior, incoming).length !== 1)
      ) {
        return [entry.task, randomUUID()] as const;
      }

      if (prior) {
        return [entry.task, prior.task.key ?? legacyKey(prior.section, prior.task)] as const;
      }

      const key =
        oldKeys.has(legacy) || legacyCounts.get(legacy)?.length !== 1 ? randomUUID() : legacy;

      return [entry.task, key] as const;
    }),
  );

  return {
    ...next,
    mock: {
      ...next.mock,
      sections: next.mock.sections.map((section) =>
        section.kind === "written"
          ? { ...section, tasks: section.tasks?.map((task) => ({ ...task, key: keys.get(task) })) }
          : section,
      ),
    },
  };
}

function toTask({
  section,
  task,
  provisional: isProvisional = false,
}: {
  provisional?: boolean;
  section: Pick<Section, "minutes" | "name" | "ownName" | "session">;
  task: Task;
}) {
  return {
    count: task.count,
    description: task.description,
    grading: task.grading ?? LEVELS,
    handwritten: task.handwritten ?? null,
    key: task.key ?? legacyKey(section, task),
    lines: task.lines ?? null,
    maxWords: task.maxWords ?? null,
    minLines: task.minLines ?? null,
    minWords: task.minWords ?? null,
    minutes: section.minutes && section.minutes > 0 ? section.minutes : null,
    paper: section.name,
    ...(isProvisional && { provisional: true }),
    points: task.points ?? null,
    section: getSectionName(section),
    session: section.session ?? null,
    subjects: task.subjects ?? null,
  };
}

export function statedWritingTasks(tasks: readonly ReturnType<typeof toTask>[]) {
  return tasks
    .filter((task) => !task.provisional)
    .map(({ count, description }) => ({ count, description }));
}

function provisional(description: string, key?: string): Task {
  return { count: 1, description, ...(key && { key }) };
}

export function sharesObjectiveClock({
  section,
  sections,
}: {
  section: Pick<Section, "day" | "name">;
  sections: readonly Pick<Section, "day" | "kind" | "name">[];
}): boolean {
  return sections.some(
    (other) =>
      other.kind === "objective" &&
      other.day === section.day &&
      label(other.name) === label(section.name),
  );
}

export function listWrittenTasks({
  day,
  structure,
}: {
  day?: number | null;
  structure: ExamStructure | null;
}): ReturnType<typeof toTask>[] {
  const sections = structure?.mock?.sections ?? [];
  const written = sections.filter((section) => section.kind === "written");

  if (written.length > 0) {
    return written
      .filter((section) => day === undefined || section.day === day)
      .flatMap((section) => {
        const tasks = section.tasks?.length
          ? section.tasks
          : [provisional(getSectionName(section), section.taskKey)];

        const shared = sharesObjectiveClock({ section, sections });

        return tasks.map((task) =>
          toTask({
            provisional: !section.tasks?.length,
            section: shared ? { ...section, minutes: null } : section,
            task,
          }),
        );
      });
  }

  const essay = findEssayFallback(structure);

  if (!essay || (day !== undefined && (essay.shared?.day ?? null) !== day)) {
    return [];
  }

  return [
    toTask({
      provisional: true,
      section: essay.section,
      task: provisional(essay.description, essay.format.taskKey),
    }),
  ];
}

/** The one essay an exam with an essay format and no written section is practiced as. */
function findEssayFallback(structure: ExamStructure | null) {
  const sections = structure?.mock?.sections ?? [];
  const essays = structure?.formats.filter((format) => format.kind === "essay") ?? [];
  const format = essays[0];

  if (!format) {
    return null;
  }

  const named = essays.flatMap((essay) => essay.sections ?? []);

  const associated = sections.filter((section) =>
    named.some((name) => label(name) === label(section.name)),
  );

  const shared = associated.length === 1 ? associated[0] : undefined;
  const description = format.description || shared?.name || "Essay";

  return {
    description,
    format,
    section: { minutes: null, name: shared?.name ?? description, session: shared?.session },
    shared,
  };
}

export function keepSectionKeys(section: Section): Section {
  if (section.kind !== "written") {
    return section;
  }

  if (!section.tasks?.length) {
    return {
      ...section,
      taskKey: section.taskKey ?? legacyKey(section, provisional(section.name)),
    };
  }

  return {
    ...section,
    tasks: section.tasks.map((task) => ({ ...task, key: task.key ?? legacyKey(section, task) })),
  };
}

function keepEssayKey(structure: ExamStructure): ExamStructure["formats"] {
  const written = structure.mock?.sections.some((section) => section.kind === "written");
  const essay = written ? null : findEssayFallback(structure);

  if (!essay) {
    return structure.formats;
  }

  const key = essay.format.taskKey ?? legacyKey(essay.section, provisional(essay.description));

  return structure.formats.map((format) =>
    format === essay.format ? { ...format, taskKey: key } : format,
  );
}

/**
 * Keys every written task by the official words before an exam is read in another language, so a
 * task's key is the same in every language, a task the notice doesn't list included.
 */
export function preserveWrittenTaskKeys(structure: ExamStructure): ExamStructure {
  return {
    ...structure,
    formats: keepEssayKey(structure),
    ...(structure.mock && {
      mock: { ...structure.mock, sections: structure.mock.sections.map(keepSectionKeys) },
    }),
  };
}
