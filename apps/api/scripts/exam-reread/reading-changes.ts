import { type BlueprintContent } from "@zoonk/core/library/exams/blueprint-contract";
import { coversConvention } from "@zoonk/core/library/exams/stored-tasks";
import { ITEM_NUMBER } from "@zoonk/utils/string";

type Mock = NonNullable<BlueprintContent["structure"]["mock"]>;
type Task = NonNullable<Mock["sections"][number]["tasks"]>[number];
type Path = (number | string)[];

export type ReadingChanges = { changed: string[]; gained: string[] };

/** Where a reading quotes or words what it read, which differs every time it reads the same rule. */
const WORDING = new Set([
  "basis",
  "checkedAt",
  "citation",
  "citations",
  "description",
  "passage",
  "text",
]);

/** Compared on their own: a re-read only adds levels, and words a convention its own way. */
const OWN_RULES = new Set(["awards", "conventions"]);

const VALUE_LENGTH = 80;

function show(value: unknown): string {
  const text = JSON.stringify(value) ?? "nothing";
  return text.length > VALUE_LENGTH ? `${text.slice(0, VALUE_LENGTH)}…` : text;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNameList(value: unknown[]): value is string[] {
  return value.every((item) => typeof item === "string");
}

function toItemNumber(name: string): string | null {
  return ITEM_NUMBER.exec(name)?.[0].trim() ?? null;
}

/**
 * A syllabus topic by its number, since each re-read words some topics anew; by its words when a
 * number repeats, as when each heading counts from 1, or when the list isn't topics.
 */
function toNameKeys({ path, names }: { path: Path; names: string[] }): string[] {
  const numbers = names.map((name) => toItemNumber(name));
  const numbered = numbers.filter((number) => number !== null);
  const isUnique = new Set(numbered).size === numbered.length;

  return path.at(-1) === "topics" && isUnique
    ? names.map((name, index) => numbers[index] ?? name)
    : names;
}

function diffNames({ path, saved, stored }: { path: Path; saved: unknown; stored: string[] }) {
  const names = Array.isArray(saved) ? saved.filter((name) => typeof name === "string") : [];
  const kept = new Set(toNameKeys({ names, path }));
  const keys = toNameKeys({ names: stored, path });
  const lost = stored.filter((_name, index) => !kept.has(keys[index] ?? ""));

  return lost.length > 0
    ? [`${path.join(".")}: ${lost.length} of ${stored.length} missing, such as ${show(lost[0])}`]
    : [];
}

/** Every stored value the saved content holds differently or not at all, wording aside. */
function diffStored({
  path,
  saved,
  stored,
}: {
  path: Path;
  saved: unknown;
  stored: unknown;
}): string[] {
  if (Array.isArray(stored) && isNameList(stored)) {
    return diffNames({ path, saved, stored });
  }

  if (Array.isArray(stored)) {
    const items = Array.isArray(saved) ? saved : [];

    return stored.flatMap((item, index) =>
      diffStored({ path: [...path, index], saved: items[index], stored: item }),
    );
  }

  if (isRecord(stored) && !isRecord(saved)) {
    return [`${path.join(".")}: missing`];
  }

  if (isRecord(stored) && isRecord(saved)) {
    const fields = saved;

    return Object.entries(stored)
      .filter(([key]) => !WORDING.has(key) && !OWN_RULES.has(key))
      .flatMap(([key, value]) =>
        diffStored({ path: [...path, key], saved: fields[key], stored: value }),
      );
  }

  return JSON.stringify(stored) === JSON.stringify(saved)
    ? []
    : [`${path.join(".")}: ${show(stored)} → ${show(saved)}`];
}

function nameRule(text: string): string {
  return `"${text.slice(0, VALUE_LENGTH)}…"`;
}

/** A task's key, which learners' written answers point to, or its number, or its place. */
function nameTask(task: Task, index: number): string {
  return task.key ?? task.officialIdentifier ?? `#${index + 1}`;
}

function pairTasks({ saved, stored }: { saved?: Mock; stored?: Mock }) {
  return (stored?.sections ?? []).flatMap((section, sectionIndex) =>
    (section.tasks ?? []).map((task, index) => {
      const others = saved?.sections[sectionIndex]?.tasks ?? [];

      const match = others.find(
        (other, otherIndex) => nameTask(other, otherIndex) === nameTask(task, index),
      );

      return {
        label: `part ${sectionIndex + 1} task ${task.officialIdentifier ?? `#${index + 1}`}`,
        saved: match,
        stored: task,
      };
    }),
  );
}

type Award = NonNullable<NonNullable<Task["grading"]>["criteria"][number]["awards"]>[number];

/** What a level gives: its points, its range's top and how many counted elements it needs. */
function scoreOf({ count, points, pointsHigh }: Award): string {
  return JSON.stringify({ count, points, pointsHigh });
}

function compareGrading({ label, saved, stored }: { label: string; saved?: Task; stored: Task }) {
  const savedCriteria = saved?.grading?.criteria ?? [];
  const conventions = (saved?.grading?.conventions ?? []).map(({ text }) => text);

  const levels = (stored.grading?.criteria ?? []).flatMap((criterion, index) => {
    const kept = new Set((savedCriteria[index]?.awards ?? []).map((award) => scoreOf(award)));
    const lost = (criterion.awards ?? []).filter((award) => !kept.has(scoreOf(award)));

    return lost.map((award) => `${label} criterion ${index + 1} level ${scoreOf(award)}: missing`);
  });

  const lostRules = (stored.grading?.conventions ?? []).flatMap(({ text }) =>
    conventions.some((fuller) => coversConvention({ fuller, rule: text }))
      ? []
      : [`${label} convention ${nameRule(text)}`],
  );

  return [...levels, ...lostRules];
}

function listGained({ label, saved, stored }: { label: string; saved?: Task; stored: Task }) {
  const storedCriteria = stored.grading?.criteria ?? [];
  const had = (stored.grading?.conventions ?? []).map(({ text }) => text);

  const levels = (saved?.grading?.criteria ?? []).flatMap((criterion, index) => {
    const [before, after] = [
      storedCriteria[index]?.awards?.length ?? 0,
      criterion.awards?.length ?? 0,
    ];

    return after > before ? [`${label} criterion ${index + 1} levels: ${before} → ${after}`] : [];
  });

  const rules = (saved?.grading?.conventions ?? []).flatMap(({ text }) =>
    had.some(
      (rule) =>
        coversConvention({ fuller: text, rule }) || coversConvention({ fuller: rule, rule: text }),
    )
      ? []
      : [`${label} convention ${nameRule(text)}`],
  );

  return [...levels, ...rules];
}

/**
 * What a re-read would change in what a learner's mock exam and planner read: every stored fact it
 * drops or holds differently, and the levels and conventions it adds.
 */
export function compareReading({
  saved,
  stored,
}: {
  saved: BlueprintContent;
  stored: BlueprintContent;
}): ReadingChanges {
  const tasks = pairTasks({
    saved: saved.structure.mock ?? undefined,
    stored: stored.structure.mock ?? undefined,
  });

  const setAside =
    saved.edition.setAside && !stored.edition.setAside
      ? [`reading set aside: ${show(saved.edition.setAside)}`]
      : [];

  return {
    changed: [
      ...setAside,
      ...diffStored({ path: [], saved, stored }),
      ...tasks.flatMap((task) => compareGrading(task)),
    ],
    gained: tasks.flatMap((task) => listGained(task)),
  };
}
