import { type PlanDeepening } from "../../../plans/path/deepening-settings";
import {
  type ChapterMove,
  type PlanGraph,
  type PlanGraphSkill,
  type PlanSettings,
} from "../../../plans/path/plan-state";

export type NewBandChapter = {
  chapterId: string;
  /** Every lesson but the script's reading one. */
  lessons: { id: string; title: string }[];
  /** Teaches signs the next chapters' reading builds on, so a learner past the chapter still gets it. */
  reading: { id: string; title: string } | null;
  /** The situation it teaches, which plans and stored graphs name it by. */
  skillId: string;
  title: string;
};

/** A band outlined again: what stands where each of its old chapters stood. */
export type BandReplacement = {
  chapters: readonly NewBandChapter[];
  courseId: string;
  /** The band's old chapters that teach each skill; none for a skill nobody had outlined. */
  oldChaptersBySkill: ReadonlyMap<string, readonly string[]>;
  /** By old chapter, and by skill for one nobody had outlined: null when no new chapter teaches it. */
  replacedBy: ReadonlyMap<string, string | null>;
};

type Choices = Pick<PlanSettings, "chapterMoves" | "deepenings">;

function listNewChapters(band: BandReplacement, skillId: string): string[] {
  const old = band.oldChaptersBySkill.get(skillId) ?? [];
  const keys = old.length > 0 ? old : [skillId];

  return [...new Set(keys.flatMap((key) => band.replacedBy.get(key) ?? []))];
}

function toNewSkills(band: BandReplacement, skillId: string): string[] {
  const chapterIds = listNewChapters(band, skillId);

  return band.chapters.flatMap((chapter) =>
    chapterIds.includes(chapter.chapterId) ? [chapter.skillId] : [],
  );
}

/**
 * What the learner asked for by name (`added`, a chapter to go first, a topic to go deeper into)
 * and no new chapter teaches stays in their plan, to be outlined on its own.
 */
function listKeptSkills({
  added,
  band,
  settings: { chapterMoves = [], deepenings = [] },
}: {
  added: ReadonlySet<string>;
  band: BandReplacement;
  settings: Choices;
}): Set<string> {
  const asked = [
    ...added,
    ...chapterMoves.flatMap((move) => (move.to === "next" ? move.skillIds : [])),
    ...deepenings.map((deepening) => deepening.skillId),
  ];

  return new Set(
    asked.filter((id) => band.oldChaptersBySkill.has(id) && toNewSkills(band, id).length === 0),
  );
}

/**
 * A graph made for one purpose, such as a trip, teaches only the new chapters that stand for its
 * own; one that taught most of the band teaches all of it, what's new included.
 */
function pickChapters({
  band,
  replaced,
}: {
  band: BandReplacement;
  replaced: readonly PlanGraphSkill[];
}): readonly NewBandChapter[] {
  const old = new Set([...band.oldChaptersBySkill.values()].flat());

  const taught = new Set(
    replaced.flatMap(({ skillId }) => band.oldChaptersBySkill.get(skillId) ?? []),
  );

  const named = new Set(replaced.flatMap(({ skillId }) => listNewChapters(band, skillId)));
  const own = band.chapters.filter((chapter) => named.has(chapter.chapterId));

  return taught.size * 2 >= old.size || own.length === 0 ? band.chapters : own;
}

function toStart(band: BandReplacement, chapterId: string | null): string | null {
  return chapterId && band.replacedBy.has(chapterId)
    ? (band.replacedBy.get(chapterId) ?? null)
    : chapterId;
}

/** The graph with the band's new situations, in course order, or null when it teaches none of it. */
export function replaceBandInGraph({
  added = new Set(),
  band,
  graph,
  settings = {},
}: {
  /** Topics the learner added to the plan by name. */
  added?: ReadonlySet<string>;
  band: BandReplacement;
  graph: PlanGraph;
  settings?: Choices;
}): PlanGraph | null {
  const kept = listKeptSkills({ added, band, settings });

  const replaced = graph.skills.filter(
    ({ skillId }) => band.oldChaptersBySkill.has(skillId) && !kept.has(skillId),
  );

  const [first] = replaced;

  if (!first) {
    return null;
  }

  const outlined = replaced.every((skill) => skill.outlined);
  const round = Math.min(...replaced.map((skill) => skill.round));

  const skills = pickChapters({ band, replaced }).map(
    ({ lessons, skillId, title }): PlanGraphSkill => ({
      area: first.area,
      courseIds: [band.courseId],
      lessons: Math.max(1, lessons.length),
      name: title,
      ...(outlined && { outlined }),
      round,
      skillId,
      weight: null,
    }),
  );

  const index = graph.skills.indexOf(first);
  const others = graph.skills.filter((skill) => !replaced.includes(skill));
  const before = others.filter((skill) => graph.skills.indexOf(skill) < index);
  const outline = graph.courseOutline;
  const end = outline?.endChapterId && toStart(band, outline.endChapterId);

  return {
    ...graph,
    ...(outline && {
      courseOutline: {
        courseId: outline.courseId,
        ...(end && { endChapterId: end }),
        ...(outline.instrument && { instrument: outline.instrument }),
        levels: outline.levels,
        startChapterId: toStart(band, outline.startChapterId),
      },
    }),
    skills: [...before, ...skills, ...others.slice(before.length)],
  };
}

/** A new chapter leaves the plan only when every old one it stands for had. */
function isLeftOut({
  band,
  chapter,
  out,
}: {
  band: BandReplacement;
  chapter: NewBandChapter;
  out: ReadonlySet<string>;
}): boolean {
  const old = [...band.replacedBy].flatMap(([key, chapterId]) =>
    chapterId === chapter.chapterId ? [key] : [],
  );

  return old.every((key) => out.has(key));
}

function replaceMoves({
  band,
  kept,
  leftOutChapters,
  moves,
}: {
  band: BandReplacement;
  kept: ReadonlySet<string>;
  leftOutChapters: readonly string[];
  moves: readonly ChapterMove[];
}): ChapterMove[] {
  const out = new Set([
    ...leftOutChapters,
    ...moves
      .filter((move) => move.to === "out")
      .flatMap(({ skillIds }) =>
        skillIds.flatMap((id) => [id, ...(band.oldChaptersBySkill.get(id) ?? [])]),
      ),
  ]);

  const leaving = new Set(
    band.chapters
      .filter((chapter) => isLeftOut({ band, chapter, out }))
      .map((each) => each.skillId),
  );

  const placed = new Set<string>();

  const place = (skillIds: readonly string[]) =>
    skillIds.filter((id) => !placed.has(id) && placed.add(id));

  const moved = moves.map(({ skillIds, to }) => ({
    skillIds: place(
      skillIds.flatMap((id) => {
        if (!band.oldChaptersBySkill.has(id) || kept.has(id)) {
          return [id];
        }

        return toNewSkills(band, id).filter((skillId) => to !== "out" || leaving.has(skillId));
      }),
    ),
    to,
  }));

  const added = place([...leaving].filter((id) => leftOutChapters.length > 0 && !placed.has(id)));

  return [...moved, { skillIds: added, to: "out" as const }].filter(
    (move) => move.skillIds.length > 0,
  );
}

function replaceDeepenings({
  band,
  deepenings,
}: {
  band: BandReplacement;
  deepenings: readonly PlanDeepening[];
}): PlanDeepening[] {
  return deepenings.map((deepening) => ({
    ...deepening,
    skillId: toNewSkills(band, deepening.skillId)[0] ?? deepening.skillId,
  }));
}

/** What the learner chose about the band's old chapters, said about the ones that stand for them. */
export function replaceBandInSettings({
  added = new Set(),
  band,
  settings,
}: {
  added?: ReadonlySet<string>;
  band: BandReplacement;
  settings: PlanSettings;
}): PlanSettings {
  const { chapterLessons = [], chapterMoves = [], deepenings, ...others } = settings;
  const newChapter = (id: string) => band.chapters.find((each) => each.chapterId === id);

  const choices = chapterLessons.map((choice) => ({
    choice,
    replacement: newChapter(band.replacedBy.get(choice.chapterId) ?? ""),
  }));

  const lessons = choices.flatMap(({ choice, replacement }) => {
    if (!replacement) {
      return [choice];
    }

    return choice.included
      ? [
          {
            chapterId: replacement.chapterId,
            included: true,
            lessonIds: replacement.lessons.map((lesson) => lesson.id),
          },
        ]
      : [];
  });

  const moves = replaceMoves({
    band,
    kept: listKeptSkills({ added, band, settings }),
    leftOutChapters: choices.flatMap(({ choice, replacement }) =>
      replacement && !choice.included ? [choice.chapterId] : [],
    ),
    moves: chapterMoves,
  });

  return {
    ...others,
    ...(settings.chapterLessons && { chapterLessons: lessons }),
    ...((settings.chapterMoves || moves.length > 0) && { chapterMoves: moves }),
    ...(deepenings && { deepenings: replaceDeepenings({ band, deepenings }) }),
  };
}

type Item = { chapterId: string | null; lessonId: string | null; status: string };

const FINISHED = new Set(["done", "testedOut"]);

/**
 * The new chapters a learner is past, since every old one they had in its place is over: known when
 * they finished any of it, and passed over when they had skipped it all.
 */
export function listPassedChapters({
  band,
  items,
}: {
  band: BandReplacement;
  items: readonly Item[];
}): { chapter: NewBandChapter; status: "skipped" | "testedOut" }[] {
  const byChapter = Map.groupBy(
    items.filter((item) => item.lessonId),
    (item) => item.chapterId,
  );

  return band.chapters.flatMap((chapter) => {
    const own = [...band.replacedBy].flatMap(([key, chapterId]) =>
      chapterId === chapter.chapterId ? (byChapter.get(key) ?? []) : [],
    );

    if (own.length === 0 || own.some((item) => item.status === "todo")) {
      return [];
    }

    const status = own.some((item) => FINISHED.has(item.status)) ? "testedOut" : "skipped";
    return [{ chapter, status }];
  });
}
