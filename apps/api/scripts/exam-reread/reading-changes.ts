import { type BlueprintContent } from "@zoonk/core/library/exams/blueprint-contract";
import { coversConvention } from "@zoonk/core/library/exams/stored-tasks";

type Mock = NonNullable<BlueprintContent["structure"]["mock"]>;
type Section = Mock["sections"][number];
type Task = NonNullable<Section["tasks"]>[number];

export type ReadingChanges = { changed: string[]; gained: string[] };

/** A convention is named by its opening words. */
const RULE_OPENING = 80;

function nameRule(text: string): string {
  return `"${text.slice(0, RULE_OPENING)}…"`;
}

function subjectNames(content: BlueprintContent): string[] {
  return content.structure.subjects.map(({ name }) => name).toSorted();
}

function describeList(values: readonly string[]): string {
  return values.length > 0 ? values.join(", ") : "none";
}

function compareValue({
  label,
  saved,
  stored,
}: {
  label: string;
  saved: unknown;
  stored: unknown;
}): string[] {
  return JSON.stringify(stored) === JSON.stringify(saved)
    ? []
    : [`${label}: ${JSON.stringify(stored)} → ${JSON.stringify(saved)}`];
}

function compareSubjects({ label, saved, stored }: { label: string; saved: Task; stored: Task }) {
  const [before, after] = [stored.subjects ?? [], saved.subjects ?? []];

  return before.toSorted().join("|") === after.toSorted().join("|")
    ? []
    : [`${label} subjects: ${describeList(before)} → ${describeList(after)}`];
}

function compareLevels({ label, saved, stored }: { label: string; saved: Task; stored: Task }) {
  const savedCriteria = saved.grading?.criteria ?? [];

  return (stored.grading?.criteria ?? []).flatMap((criterion, index) => {
    const [before, after] = [
      criterion.awards?.length ?? 0,
      savedCriteria[index]?.awards?.length ?? 0,
    ];

    return after < before ? [`${label} criterion ${index + 1} levels: ${before} → ${after}`] : [];
  });
}

function compareConventions({
  label,
  saved,
  stored,
}: {
  label: string;
  saved: Task;
  stored: Task;
}) {
  const kept = (saved.grading?.conventions ?? []).map(({ text }) => text);

  return (stored.grading?.conventions ?? []).flatMap(({ text }) =>
    kept.some((fuller) => coversConvention({ fuller, rule: text }))
      ? []
      : [`${label} convention: ${nameRule(text)}`],
  );
}

function compareTask({ label, saved, stored }: { label: string; saved?: Task; stored: Task }) {
  if (!saved) {
    return [`${label}: missing`];
  }

  return [
    ...compareValue({ label: `${label} points`, saved: saved.points, stored: stored.points }),
    ...compareValue({ label: `${label} count`, saved: saved.count, stored: stored.count }),
    ...compareValue({ label: `${label} key`, saved: saved.key, stored: stored.key }),
    ...compareSubjects({ label, saved, stored }),
    ...compareLevels({ label, saved, stored }),
    ...compareConventions({ label, saved, stored }),
  ];
}

function nameTask(task: Task, index: number): string {
  return `task ${task.officialIdentifier ?? `#${index + 1}`}`;
}

function compareSection({
  index,
  saved,
  stored,
}: {
  index: number;
  saved?: Section;
  stored: Section;
}): string[] {
  const label = `part ${index + 1}`;

  if (!saved) {
    return [`${label}: missing`];
  }

  const savedTasks = saved.tasks ?? [];

  return [
    ...(["kind", "minutes", "questions"] as const).flatMap((field) =>
      compareValue({ label: `${label} ${field}`, saved: saved[field], stored: stored[field] }),
    ),
    ...(stored.tasks ?? []).flatMap((task, taskIndex) =>
      compareTask({
        label: `${label} ${nameTask(task, taskIndex)}`,
        saved: savedTasks.find(
          (other, otherIndex) => nameTask(other, otherIndex) === nameTask(task, taskIndex),
        ),
        stored: task,
      }),
    ),
  ];
}

function compareScoring({ saved, stored }: { saved?: Mock; stored?: Mock }): string[] {
  const [before, after] = [stored?.scoring, saved?.scoring];

  return [
    ...compareValue({ label: "scale", saved: after?.scale?.name, stored: before?.scale?.name }),
    ...compareValue({ label: "method", saved: after?.method, stored: before?.method }),
    ...compareValue({
      label: "marking rows",
      saved: after?.marking?.length,
      stored: before?.marking?.length,
    }),
  ];
}

function findStoredTask({ stored, task }: { stored?: Section; task: Task }): Task | undefined {
  return stored?.tasks?.find((other) => other.officialIdentifier === task.officialIdentifier);
}

function gainedLevels({ before, label, task }: { before?: Task; label: string; task: Task }) {
  return (task.grading?.criteria ?? []).flatMap((criterion, index) => {
    const [had, has] = [
      before?.grading?.criteria[index]?.awards?.length ?? 0,
      criterion.awards?.length ?? 0,
    ];

    return has > had ? [`${label} criterion ${index + 1} levels: ${had} → ${has}`] : [];
  });
}

function gainedConventions({ before, label, task }: { before?: Task; label: string; task: Task }) {
  const had = (before?.grading?.conventions ?? []).map(({ text }) => text);

  return (task.grading?.conventions ?? []).flatMap(({ text }) =>
    had.some((rule) => coversConvention({ fuller: rule, rule: text }))
      ? []
      : [`${label} convention: ${nameRule(text)}`],
  );
}

function listGained({ saved, stored }: { saved: Mock; stored?: Mock }): string[] {
  return saved.sections.flatMap((section, index) =>
    (section.tasks ?? []).flatMap((task, taskIndex) => {
      const label = `part ${index + 1} ${nameTask(task, taskIndex)}`;
      const before = findStoredTask({ stored: stored?.sections[index], task });

      return [
        ...gainedLevels({ before, label, task }),
        ...gainedConventions({ before, label, task }),
      ];
    }),
  );
}

/**
 * What a re-read would change in what a learner's mock exam and planner read: anything stored that it
 * drops or changes, and the levels and conventions it adds.
 */
export function compareReading({
  saved,
  stored,
}: {
  saved: BlueprintContent;
  stored: BlueprintContent;
}): ReadingChanges {
  const [before, after] = [stored.structure.mock ?? undefined, saved.structure.mock ?? undefined];

  return {
    changed: [
      ...compareValue({
        label: "subjects",
        saved: subjectNames(saved),
        stored: subjectNames(stored),
      }),
      ...compareValue({
        label: "question count",
        saved: saved.edition.questionCount,
        stored: stored.edition.questionCount,
      }),
      ...(before?.sections ?? []).flatMap((section, index) =>
        compareSection({ index, saved: after?.sections[index], stored: section }),
      ),
      ...compareScoring({ saved: after, stored: before }),
      ...compareValue({
        label: "check problems",
        saved: saved.edition.check?.problems ?? [],
        stored: stored.edition.check?.problems ?? [],
      }),
    ],
    gained: after ? listGained({ saved: after, stored: before }) : [],
  };
}
