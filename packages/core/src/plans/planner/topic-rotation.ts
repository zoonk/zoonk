import { type CourseLevel } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { isStandInUnit } from "./plan-item-rules";
import { type QueueUnit } from "./plan-units";
import { splitStandIns } from "./stand-in-parts";
import { CHAPTER_LESSONS } from "./stand-in-size";

export const OPEN_TOPICS = 3;
const TURN_LESSONS = 2;

type Topic = { held: boolean; skillId: string; stays: QueueUnit[][]; stayed: number };

/**
 * Under a conversation focus: the situations learners mostly talk through open before other new
 * topics of their band. `reach` caps how many waiting topics one may pass, so a course-ordered plan
 * keeps its order beyond the topics it already runs side by side. A topic the learner started
 * (`startedSkillIds`, a chapter in progress) or the one holding the plan's pinned first lesson is
 * never passed.
 */
export type TalkFirst = {
  bands: ReadonlyMap<string, CourseLevel>;
  reach: number;
  spokenSkillIds: ReadonlySet<string>;
  startLessonId: string | null;
  startedSkillIds: ReadonlySet<string>;
};

type Stay = { taken: number; topic: Topic; units: QueueUnit[] };

/** One stay per written chapter, then the lessons not written yet in chapter-sized stays. */
function listStays(units: readonly QueueUnit[]): QueueUnit[][] {
  const chapters = Map.groupBy(
    units.filter((unit) => !isStandInUnit(unit)),
    (unit) => unit.chapterId ?? unit.key,
  );

  return [
    ...chapters.values(),
    ...chunk(splitStandIns(units.filter((unit) => isStandInUnit(unit))), CHAPTER_LESSONS),
  ];
}

function isHeld({ talkFirst, units }: { talkFirst?: TalkFirst; units: readonly QueueUnit[] }) {
  return units.some(
    (unit) =>
      unit.inProgress === true ||
      talkFirst?.startedSkillIds.has(unit.skillId ?? "") === true ||
      (unit.lessonId !== null && unit.lessonId === talkFirst?.startLessonId),
  );
}

/**
 * The topic opening next: the first ready one, or under `talkFirst` a ready spoken-interaction one
 * of the same band that hasn't opened yet, when neither the first one nor any it passes is held.
 */
function pickNext({
  isReady,
  talkFirst,
  waiting,
}: {
  isReady: (topic: Topic) => boolean;
  talkFirst?: TalkFirst;
  waiting: readonly Topic[];
}): Topic | undefined {
  const first = waiting.find((topic) => isReady(topic));

  if (!first || !talkFirst || first.stayed > 0 || talkFirst.spokenSkillIds.has(first.skillId)) {
    return first;
  }

  const band = talkFirst.bands.get(first.skillId);

  const reachable = waiting.slice(
    waiting.indexOf(first),
    waiting.indexOf(first) + talkFirst.reach + 1,
  );

  const spoken = reachable.find(
    (topic) =>
      topic.stayed === 0 &&
      talkFirst.spokenSkillIds.has(topic.skillId) &&
      talkFirst.bands.get(topic.skillId) === band &&
      isReady(topic),
  );

  if (!spoken) {
    return first;
  }

  const passed = reachable.slice(0, reachable.indexOf(spoken));
  return passed.some((topic) => topic.held) ? first : spoken;
}

function rotatePhase({
  prerequisites,
  talkFirst,
  units,
}: {
  prerequisites: ReadonlyMap<string, readonly string[]>;
  talkFirst?: TalkFirst;
  units: readonly QueueUnit[];
}): QueueUnit[] {
  const topics = [...Map.groupBy(units, (unit) => unit.skillId ?? "")].map(
    ([skillId, own]): Topic => ({
      held: isHeld({ talkFirst, units: own }),
      skillId,
      stayed: 0,
      stays: listStays(own),
    }),
  );

  const bySkill = new Map(topics.map((topic) => [topic.skillId, topic]));

  const isReady = (topic: Topic) =>
    (prerequisites.get(topic.skillId) ?? []).every((skillId) => {
      const before = bySkill.get(skillId);
      return !before || before.stayed > 0 || before.stays.length === 0;
    });

  const waiting = [...topics];
  const open: Stay[] = [];
  const placed: QueueUnit[] = [];

  const fill = () => {
    while (open.length < OPEN_TOPICS) {
      const next =
        pickNext({ isReady, talkFirst, waiting }) ?? (open.length === 0 ? waiting[0] : undefined);

      if (!next) {
        return;
      }

      waiting.splice(waiting.indexOf(next), 1);
      open.push({ taken: 0, topic: next, units: next.stays.shift() ?? [] });
    }
  };

  const takeTurn = (at: number): number => {
    const stay = open[at];

    if (!stay) {
      return 0;
    }

    const turn = stay.units.splice(0, TURN_LESSONS - (stay.taken % TURN_LESSONS));
    stay.taken += turn.length;
    placed.push(...turn);

    if (stay.units.length > 0) {
      return at + 1;
    }

    open.splice(at, 1);
    stay.topic.stayed += 1;

    if (stay.topic.stays.length > 0) {
      waiting.push(stay.topic);
    }

    return at;
  };

  fill();

  for (let at = 0; open.length > 0; at %= Math.max(1, open.length)) {
    at = takeTurn(at);
    fill();
  }

  return placed;
}

function rotateOrder({
  order,
  prerequisites,
  talkFirst,
}: {
  order: readonly QueueUnit[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  talkFirst?: TalkFirst;
}): QueueUnit[] {
  const runs = order.reduce<QueueUnit[][]>((list, unit) => {
    const run = list.at(-1);
    const first = run?.[0];
    const rotates = unit.kind === "lesson" && unit.skillId !== null;

    if (rotates && first?.kind === "lesson" && first.skillId && first.phase === unit.phase) {
      run?.push(unit);
      return list;
    }

    list.push([unit]);
    return list;
  }, []);

  return runs.flatMap((run) =>
    run[0]?.kind === "lesson" && run[0].skillId
      ? rotatePhase({ prerequisites, talkFirst, units: run })
      : run,
  );
}

/**
 * A language phase teaches three topics at a time, two lessons each in turn, each staying for one
 * chapter before the next topic takes its place; every topic comes back on later rounds with its
 * next chapter. The turns come from the plan's whole `order`, finished lessons included, so a
 * re-plan lays `units`, what's left, out in the turns it already had. Under `talkFirst`, only topics not
 * started yet change places, so a late focus or tag moves only lessons not begun.
 */
export function rotateTopics({
  order,
  prerequisites,
  talkFirst,
  units,
}: {
  order: readonly QueueUnit[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  talkFirst?: TalkFirst;
  units: readonly QueueUnit[];
}): QueueUnit[] {
  const pending = Map.groupBy(splitStandIns(units), (unit) => unit.key);

  const placed = rotateOrder({ order, prerequisites, talkFirst }).flatMap((slot) => {
    const next = pending.get(slot.key)?.shift();
    return next ? [next] : [];
  });

  return [...placed, ...[...pending.values()].flat()];
}
