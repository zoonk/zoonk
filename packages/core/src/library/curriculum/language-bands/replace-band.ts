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
  /**
   * Teaches signs the next chapters' reading builds on, so a learner past the chapter still gets
   * it.
   */
  reading: { id: string; title: string } | null;
  /** The situation it teaches, which plans and stored graphs name it by. */
  skillId: string;
  title: string;
};

export type BandReplacement = {
  chapters: readonly NewBandChapter[];
  courseId: string;
  /** Every old chapter of the band, in course order, whoever's plan teaches it. */
  oldChapterIds: readonly string[];
  /**
   * The graph's own skills of the band, with the old chapters that teach each; none for a skill
   * nobody had outlined.
   */
  oldChaptersBySkill: ReadonlyMap<string, readonly string[]>;
  /**
   * By old chapter, and by skill for one nobody had outlined: null when no new chapter teaches it.
   */
  replacedBy: ReadonlyMap<string, string | null>;
};

type Choices = Pick<PlanSettings, "chapterMoves" | "deepenings">;

/** What `replacedBy` knows a skill by: its old chapters, or itself while it had none. */
function listKeys(band: BandReplacement, skillId: string): readonly string[] {
  const old = band.oldChaptersBySkill.get(skillId) ?? [];
  return old.length > 0 ? old : [skillId];
}

function listNewChapters(band: BandReplacement, skillId: string): string[] {
  return [...new Set(listKeys(band, skillId).flatMap((key) => band.replacedBy.get(key) ?? []))];
}

function toNewSkills(band: BandReplacement, skillId: string): string[] {
  const chapterIds = listNewChapters(band, skillId);

  return band.chapters.flatMap((chapter) =>
    chapterIds.includes(chapter.chapterId) ? [chapter.skillId] : [],
  );
}

/**
 * Whether the graph taught the level, not a few of its chapters, such as a trip's: at least half of
 * the chapters the course had. A skill nobody had outlined was a chapter to come.
 */
function teachesLevel(band: BandReplacement): boolean {
  const own = new Set([...band.oldChaptersBySkill.keys()].flatMap((id) => listKeys(band, id)));
  return own.size * 2 >= band.oldChapterIds.length;
}

/**
 * What no new chapter teaches and stays in the plan, to be outlined on its own: what the learner
 * asked for by name (`added`, a chapter to go first, a topic to go deeper into), and in a graph of
 * a few chapters, the ones still to come.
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
  const toCome = [...band.oldChaptersBySkill].flatMap(([id, old]) => (old.length > 0 ? [] : [id]));

  const asked = [
    ...added,
    ...chapterMoves.flatMap((move) => (move.to === "next" ? move.skillIds : [])),
    ...deepenings.map((deepening) => deepening.skillId),
    ...(teachesLevel(band) ? [] : toCome),
  ];

  return new Set(
    asked.filter((id) => band.oldChaptersBySkill.has(id) && toNewSkills(band, id).length === 0),
  );
}

/**
 * The new chapter a plan starts or ends at, in place of an old one. One nothing replaces gives way
 * to the nearest that has a replacement inside the plan, and the level's first or last chapter to
 * its new first or last.
 */
export function toNewEdge({
  band,
  chapterId,
  edge,
}: {
  band: BandReplacement;
  chapterId: string;
  edge: "end" | "start";
}): string {
  const inward = edge === "start" ? band.oldChapterIds : band.oldChapterIds.toReversed();
  const outermost = band.chapters.at(edge === "start" ? 0 : -1)?.chapterId ?? chapterId;
  const place = inward.indexOf(chapterId);

  if (place === -1) {
    return chapterId;
  }

  const replaced = inward.map((id) => band.replacedBy.get(id) ?? null);

  return place === 0
    ? outermost
    : (replaced.slice(place).find((id) => id !== null) ??
        replaced.slice(0, place).findLast((id) => id !== null) ??
        outermost);
}

function replaceOutline({
  band,
  outline,
}: {
  band: BandReplacement;
  outline: NonNullable<PlanGraph["courseOutline"]>;
}): NonNullable<PlanGraph["courseOutline"]> {
  const { endChapterId, startChapterId } = outline;

  return {
    ...outline,
    ...(endChapterId && {
      endChapterId: toNewEdge({ band, chapterId: endChapterId, edge: "end" }),
    }),
    startChapterId: startChapterId && toNewEdge({ band, chapterId: startChapterId, edge: "start" }),
  };
}

/**
 * The new chapters in a graph's own scope: the ones between its start and its end when it follows a
 * course, all of them when it taught the level, or else only those that stand for its own. A graph
 * whose few chapters all went without a replacement gets the level, so its plan still teaches.
 */
function pickChapters({
  band,
  kept,
  outline,
  replaced,
}: {
  band: BandReplacement;
  kept: ReadonlySet<string>;
  outline: PlanGraph["courseOutline"];
  replaced: readonly PlanGraphSkill[];
}): readonly NewBandChapter[] {
  if (outline?.courseId === band.courseId) {
    const ids = band.chapters.map((chapter) => chapter.chapterId);
    const start = Math.max(0, ids.indexOf(outline.startChapterId ?? ""));
    const end = ids.indexOf(outline.endChapterId ?? "");

    return band.chapters.slice(start, end < start ? undefined : end + 1);
  }

  const named = new Set(replaced.flatMap(({ skillId }) => listNewChapters(band, skillId)));
  const own = band.chapters.filter((chapter) => named.has(chapter.chapterId));

  return teachesLevel(band) || own.length + kept.size === 0 ? band.chapters : own;
}

/**
 * The graph with the band's new situations, in course order, or null when it teaches none of it.
 */
export function replaceBandInGraph({
  added = new Set(),
  band,
  graph,
  settings = {},
}: {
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
  const outline = graph.courseOutline && replaceOutline({ band, outline: graph.courseOutline });

  const skills = pickChapters({ band, kept, outline, replaced }).map(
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

  return {
    ...graph,
    ...(outline && { courseOutline: outline }),
    skills: [...before, ...skills, ...others.slice(before.length)],
  };
}

/**
 * The situations that also stand for something the learner left in their plan, so they stay in it
 * when the rest of what they stand for was taken out.
 */
function listStaying({
  band,
  moves,
}: {
  band: BandReplacement;
  moves: readonly ChapterMove[];
}): Set<string> {
  const out = new Set(
    moves
      .filter((move) => move.to === "out")
      .flatMap((move) => move.skillIds.flatMap((id) => listKeys(band, id))),
  );

  return new Set(
    [...band.oldChaptersBySkill.keys()]
      .filter((id) => !listKeys(band, id).every((key) => out.has(key)))
      .flatMap((id) => toNewSkills(band, id)),
  );
}

function replaceMoves({
  band,
  kept,
  moves,
}: {
  band: BandReplacement;
  kept: ReadonlySet<string>;
  moves: readonly ChapterMove[];
}): ChapterMove[] {
  const staying = listStaying({ band, moves });
  const placed = new Set<string>();

  const place = (skillIds: readonly string[]) =>
    skillIds.filter((id) => !placed.has(id) && placed.add(id));

  return moves
    .map(({ skillIds, to }) => ({
      skillIds: place(
        skillIds.flatMap((id) => {
          if (!band.oldChaptersBySkill.has(id) || kept.has(id)) {
            return [id];
          }

          return toNewSkills(band, id).filter((skillId) => to !== "out" || !staying.has(skillId));
        }),
      ),
      to,
    }))
    .filter((move) => move.skillIds.length > 0);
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

/**
 * What the learner chose about the band's old chapters, said about the ones that stand for them.
 */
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

  // Lessons they added and took back were never in the plan, so the choice goes with its chapter.
  const lessons = chapterLessons.flatMap((choice) => {
    const replacement = newChapter(band.replacedBy.get(choice.chapterId) ?? "");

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

  const kept = listKeptSkills({ added, band, settings });

  return {
    ...others,
    ...(settings.chapterLessons && { chapterLessons: lessons }),
    ...(settings.chapterMoves && {
      chapterMoves: replaceMoves({ band, kept, moves: chapterMoves }),
    }),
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
