import "server-only";
import { type Goal, and, prisma } from "@zoonk/db";
import { type InstrumentId } from "../../library/instruments/play-contract";
import { type PathItem } from "../../plans/path/path-item";
import {
  type BuiltPlaySet,
  type PickedPart,
  type PlaySkill,
  buildPlaySet,
  leastHeardFirst,
  loadPlaySkills,
  pickPart,
} from "../../playing/build-play-set";
import { getReviewHorizon } from "../../sessions/_utils/load-review-capsules";
import { getPlanSkillIds } from "../../sessions/_utils/review-skills";
import { type BlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { loadLessonSkillIds } from "./block-practice";
import { loadBlockTitle } from "./block-title";
import { type PathFacts } from "./path-facts";
import { getPlanInstrument } from "./plan-instrument";
import { type StopBlockPlan, getAskedLessonIds } from "./stop-block-plan";
import { type PathStop } from "./stop-target";

const REVIEW_PARTS = 3;
const PRACTICE_PARTS = 4;
const PARTS_BEFORE_TUNE = 2;

type PlayDay = { facts: PathFacts; goal: Goal };

function pickEach(skills: readonly PlaySkill[]): PickedPart[] {
  return skills.flatMap((skill) => {
    const part = pickPart(skill);
    return part ? [{ part, skill }] : [];
  });
}

async function loadDueSkillIds({ facts, goal: { userId } }: PlayDay): Promise<string[]> {
  const horizon = getReviewHorizon({ localDate: facts.today, timeZone: facts.timeZone });

  const due = await prisma.orm.public.LearnerSkill.where((row) =>
    and(
      row.due.lt(horizon.until),
      row.lastReviewedAt.lt(horizon.todayStart),
      row.reps.gt(0),
      row.skillId.in(getPlanSkillIds(facts)),
      row.userId.eq(userId),
    ),
  )
    .orderBy([(row) => row.due.asc(), (row) => row.skillId.asc()])
    .select("skillId")
    .all();

  return due.map(({ skillId }) => skillId);
}

/**
 * The day's Review of an instrument: up to three parts whose skills are due, the least heard
 * first. Null when nothing is due.
 */
export async function buildPlayReview({
  facts,
  goal,
  instrument,
}: PlayDay & { instrument: InstrumentId }): Promise<BuiltPlaySet | null> {
  const skillIds = await loadDueSkillIds({ facts, goal });

  if (skillIds.length === 0) {
    return null;
  }

  const { language, userId } = goal;
  const skills = await loadPlaySkills({ instrument, language, skillIds, userId });

  return buildPlaySet({
    instrument,
    language,
    picked: pickEach(leastHeardFirst(skills).slice(0, REVIEW_PARTS)),
  });
}

/** The stage's own piece: the last tune its lessons teach, else the last thing they teach. */
function findStageTune(skills: readonly PlaySkill[]): PickedPart | null {
  const parts = skills.flatMap((skill) => skill.parts.map((part) => ({ part, skill })));
  return parts.findLast(({ part }) => part.tune) ?? parts.at(-1) ?? null;
}

async function loadLessonSkills({
  goal: { language, userId },
  instrument,
  lessons,
}: Pick<PlayDay, "goal"> & { instrument: InstrumentId; lessons: readonly PathItem[] }) {
  const skillIds = await loadLessonSkillIds(getAskedLessonIds(lessons));
  return loadPlaySkills({ instrument, language, skillIds, userId });
}

async function pickStopParts({
  goal,
  instrument,
  stop: { block, item, stage },
}: Pick<PlayDay, "goal"> & { instrument: InstrumentId; stop: PathStop }): Promise<PickedPart[]> {
  if (stage.end?.key !== item.key) {
    const skills = await loadLessonSkills({ goal, instrument, lessons: block.lessons });
    return pickEach(leastHeardFirst(skills).slice(0, PRACTICE_PARTS));
  }

  const lessons = stage.items.filter((row) => row.kind === "lesson");
  const skills = await loadLessonSkills({ goal, instrument, lessons });
  const tune = findStageTune(skills);
  const before = leastHeardFirst(skills.filter((skill) => skill !== tune?.skill));

  return [...pickEach(before.slice(0, PARTS_BEFORE_TUNE)), ...(tune ? [tune] : [])];
}

/** More practice on what these skills taught, among the ones already played. Null before any was. */
export async function buildPlayPractice({
  goal: { language, userId },
  instrument,
  skillIds,
}: Pick<PlayDay, "goal"> & {
  instrument: InstrumentId;
  skillIds: readonly string[];
}): Promise<BuiltPlaySet | null> {
  const skills = await loadPlaySkills({ instrument, language, skillIds, userId });
  const played = skills.filter(({ last, parts }) => parts.some((part) => last.has(part.key)));

  return buildPlaySet({
    instrument,
    language,
    picked: pickEach(leastHeardFirst(played).slice(0, PRACTICE_PARTS)),
  });
}

/** An instrument's blocks and stages end in a set to play, never in questions. */
export function isPlayStop({ facts, stop }: { facts: PathFacts; stop: PathStop }): boolean {
  return stop.item.kind !== "lesson" && getPlanInstrument(facts) !== null;
}

/** Closes a block with a set mixing its lessons' parts, and a stage with its tune. */
export async function planPlayStop({
  facts,
  goal,
  stop,
}: PlayDay & { stop: PathStop }): Promise<StopBlockPlan> {
  const { block, item } = stop;
  const instrument = getPlanInstrument(facts);

  if (!instrument) {
    return { status: "gone" };
  }

  const [picked, title] = await Promise.all([
    pickStopParts({ goal, instrument, stop }),
    loadBlockTitle({ block, client: prisma, facts }),
  ]);

  const set = buildPlaySet({ instrument, language: goal.language, picked });

  return set
    ? {
        block: {
          canDo: null,
          estimatedMinutes: set.minutes,
          kind: "practice",
          lessonId: null,
          payload: { ...toPlayPayload(set), planItemId: item.id, planItemKey: item.key, title },
        },
        starts: true,
        status: "ready",
      }
    : { status: "gone" };
}

export function toPlayPayload({ fields, skillIds }: BuiltPlaySet): BlockPayload {
  return toBlockPayload({ play: fields, skillIds });
}
