import { normalizeString } from "@zoonk/utils/string";
import { type PassedChapter } from "../_utils/passed-chapters";
import { countLessons } from "../_utils/stand-in-lessons";
import { type PlanPathFields } from "../plan-path-view-contract";
import { chapterKey } from "./chapter-turns";
import { getSkillArea, listPassedOver } from "./graph-areas";
import { type PathItem } from "./path-item";
import { listPathStages } from "./path-stages";
import { LEARN_KINDS } from "./plan-item-rules";
import { type PlanState } from "./plan-state";

type SkippedRow = PlanPathFields["skipped"]["rows"][number];

/** How to bring a row back: by the items it holds, or by the plan's choice that left it out. */
export type AddBack =
  | { itemKeys: string[]; kind: "items" }
  | { area: string; kind: "area" }
  | { area: string; kind: "basics" }
  | { kind: "base"; skillId: string }
  | ({ kind: "chapter" } & Pick<PassedChapter, "chapterId" | "skillIds" | "title">);

export type SkippedEntry = { addBack: AddBack; row: SkippedRow };

type Titles = ReadonlyMap<string, string>;

function isLeftOut(item: PathItem): boolean {
  return LEARN_KINDS.has(item.kind) && (item.status === "skipped" || item.status === "testedOut");
}

function toItemsEntry({
  items,
  ...row
}: Pick<SkippedRow, "key" | "kind" | "number" | "title"> & {
  items: readonly PathItem[];
}): SkippedEntry {
  return {
    addBack: { itemKeys: items.map((item) => item.key), kind: "items" },
    row: {
      ...row,
      items:
        items.length > 1
          ? items.flatMap(({ key, lessonId, title }) => (lessonId ? [{ key, title }] : []))
          : [],
      lessons: countLessons(items),
    },
  };
}

/** A chapter left out whole is one row; a lesson left out of one that goes on is its own. */
function listChapterEntries({
  chapterTitles,
  items,
  left,
}: {
  chapterTitles: Titles;
  items: readonly PathItem[];
  left: readonly PathItem[];
}): SkippedEntry[] {
  const kept = new Set(
    items
      .filter((item) => LEARN_KINDS.has(item.kind) && !isLeftOut(item))
      .map((item) => chapterKey(item)),
  );

  return [...Map.groupBy(left, (item) => chapterKey(item))].flatMap(([key, rows]) => {
    const [first] = rows;

    if (!first) {
      return [];
    }

    if (kept.has(key) || (rows.length === 1 && first.lessonId)) {
      return rows.map((item) =>
        toItemsEntry({
          items: [item],
          key: item.key,
          kind: "lesson",
          number: null,
          title: item.title,
        }),
      );
    }

    return [
      toItemsEntry({
        items: rows,
        key,
        kind: "chapter",
        number: null,
        title: chapterTitles.get(first.chapterId ?? "") ?? first.title,
      }),
    ];
  });
}

function listSubjectEntries({ graph, settings }: Pick<PlanState, "graph" | "settings">) {
  const skipped = new Set(settings.skippedAreas.map((area) => normalizeString(area)));

  const groups = Map.groupBy(
    graph.skills.filter((skill) => !skill.extra),
    (skill) => getSkillArea(skill),
  );

  return [...groups].flatMap(([area, skills]): SkippedEntry[] =>
    skipped.has(normalizeString(area))
      ? [
          {
            addBack: { area, kind: "area" },
            row: {
              items: [],
              key: `subject:${area}`,
              kind: "subject",
              lessons: skills.reduce((sum, skill) => sum + skill.lessons, 0),
              number: null,
              title: area,
            },
          },
        ]
      : [],
  );
}

/** Foundations come back as they were left out: a base by itself, a subject's basics together. */
function listBasicEntries({
  graph,
  prerequisites,
  settings,
}: Pick<PlanState, "graph" | "settings"> & {
  prerequisites: ReadonlyMap<string, readonly string[]>;
}): SkippedEntry[] {
  const skills = new Map(graph.skills.map((skill) => [skill.skillId, skill]));
  const skippedAreas = new Set(settings.skippedAreas);

  const passed = listPassedOver({ graph, prerequisites, settings }).filter(
    ({ area }) => !skippedAreas.has(area),
  );

  const sizeOf = (ids: readonly string[]) =>
    ids.reduce((sum, id) => sum + (skills.get(id)?.lessons ?? 0), 0);

  const bases = passed.flatMap(({ choice, skillId }): SkippedEntry[] =>
    choice === "skip"
      ? [
          {
            addBack: { kind: "base", skillId },
            row: {
              items: [],
              key: `basic:${skillId}`,
              kind: "basic",
              lessons: sizeOf([skillId]),
              number: null,
              title: skills.get(skillId)?.name ?? null,
            },
          },
        ]
      : [],
  );

  const areas = Map.groupBy(
    passed.filter(({ choice }) => choice === "pastBasics"),
    ({ area }) => area,
  );

  return [
    ...bases,
    ...[...areas].map(([area, rows]): SkippedEntry => ({
      addBack: { area, kind: "basics" },
      row: {
        items: [],
        key: `basics:${area}`,
        kind: "basic",
        lessons: sizeOf(rows.map(({ skillId }) => skillId)),
        number: null,
        title: area,
      },
    })),
  ];
}

/**
 * The chapters before a language learner's start, each coming back as the next one to study. One they
 * began goes by its next lesson, since their plan shows the chapter itself as studied.
 */
function listBeforeStartEntries(passed: readonly PassedChapter[]): SkippedEntry[] {
  return passed.map(({ chapterId, lessons, nextTitle, skillIds, title }) => ({
    addBack: { chapterId, kind: "chapter", skillIds, title },
    row: {
      items: [],
      key: `start:${chapterId ?? skillIds.join("+")}`,
      kind: "basic",
      lessons,
      number: null,
      title: nextTitle ?? title,
    },
  }));
}

/**
 * What the learner isn't studying: lessons they skipped, lessons a test found known, the
 * subjects and basics left out, and what a language plan passed over before their start. One row for the largest thing left out whole.
 */
export function listSkipped({
  chapterTitles,
  graph,
  items,
  passedBeforeStart,
  prerequisites,
  settings,
}: Pick<PlanState, "graph" | "settings"> & {
  chapterTitles: Titles;
  items: readonly PathItem[];
  passedBeforeStart: readonly PassedChapter[];
  /** Needed only where a subject starts past its basics. */
  prerequisites: ReadonlyMap<string, readonly string[]>;
}): SkippedEntry[] {
  const skippedSkills = new Set(
    graph.skills
      .filter((skill) => settings.skippedAreas.includes(getSkillArea(skill)))
      .map((skill) => skill.skillId),
  );

  const passedIds = new Set(passedBeforeStart.map((chapter) => chapter.chapterId));

  // A lesson skipped before its chapter was passed over comes back with it, from one row.
  const path = items.filter(
    (item) =>
      !(item.skillId && skippedSkills.has(item.skillId)) &&
      !(item.status === "skipped" && item.chapterId && passedIds.has(item.chapterId)),
  );

  const stages = listPathStages(path).flatMap(({ id, items: rows, number }) => {
    const lessons = rows.filter((item) => LEARN_KINDS.has(item.kind));

    return number !== null && lessons.every((item) => isLeftOut(item))
      ? [{ id, lessons, number }]
      : [];
  });

  const covered = new Set(stages.flatMap(({ lessons }) => lessons));

  return [
    ...stages.map(({ id, lessons, number }) =>
      toItemsEntry({ items: lessons, key: `stage:${id}`, kind: "stage", number, title: null }),
    ),
    ...listChapterEntries({
      chapterTitles,
      items: path,
      left: path.filter((item) => isLeftOut(item) && !covered.has(item)),
    }),
    ...listSubjectEntries({ graph, settings }),
    ...listBasicEntries({ graph, prerequisites, settings }),
    ...listBeforeStartEntries(passedBeforeStart),
  ];
}
