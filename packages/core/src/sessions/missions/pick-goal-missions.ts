import { type PathItem } from "../../plans/path/path-item";
import { listStages } from "../../plans/path/stages";
import { type GoalAgenda, type GoalStop, type StopKind } from "../../stops/goal-next-contract";
import { type MissionKind, type MissionPick } from "./catalog";

const MISSIONS_A_DAY = 3;
const MAX_STAGE_LESSONS = 2;

/** The day's mistakes alone make no mission: `practiceMistakesCandidate` offers one when they pile up. */
const STOP_MISSIONS: Readonly<Record<Exclude<StopKind, "mistakes">, MissionKind>> = {
  call: "call",
  essay: "essay",
  lesson: "somethingNew",
  mock: "mock",
  practice: "practice",
  review: "review",
  test: "practice",
  trickster: "challenge",
};

/** What only some blocks hold, so it's offered whenever the current one does. */
const DISTINCTIVE: readonly MissionKind[] = ["challenge", "mock", "essay"];

const ROTATION: readonly MissionKind[] = [
  "practice",
  "pronunciation",
  "call",
  "askBuddy",
  "weakSpot",
];

export type GoalMissionFacts = {
  items: readonly PathItem[];
  next: GoalAgenda;
  outside: readonly MissionPick[];
  /** The goal's earlier days, most recent first. */
  recentPicks: readonly (readonly MissionKind[])[];
};

function isLeft({ status }: Pick<GoalStop, "status">): boolean {
  return status === "active" || status === "later" || status === "todo";
}

export function listStopsLeft(next: GoalAgenda): GoalStop[] {
  return next.status === "study"
    ? [...next.block.stops, ...(next.review ? [next.review] : [])].filter((stop) => isLeft(stop))
    : [];
}

export function getStopMission(stop: Pick<GoalStop, "kind">): MissionKind | null {
  return stop.kind === "mistakes" ? null : STOP_MISSIONS[stop.kind];
}

/** The learner's stage once its last one or two lessons are left, never a whole one. */
function findStageMission({
  items,
  stops,
}: {
  items: readonly PathItem[];
  stops: readonly GoalStop[];
}): MissionPick | null {
  const offered = new Set(stops.flatMap((stop) => stop.lessonId ?? []));
  const stage = listStages(items).find(({ state }) => state === "current");
  const lessons = stage?.lessons ?? [];
  const left = lessons.filter(({ status }) => status === "todo");

  const lessonIds = left.flatMap(({ lessonId }) =>
    lessonId && offered.has(lessonId) ? lessonId : [],
  );

  return lessonIds.length > 0 &&
    lessonIds.length === left.length &&
    left.length < lessons.length &&
    left.length <= MAX_STAGE_LESSONS
    ? { anchor: { lessonIds }, kind: "finishChapter", total: lessonIds.length }
    : null;
}

function listCandidates({ items, next, outside }: GoalMissionFacts): MissionPick[] {
  const stops = listStopsLeft(next);
  const kinds = new Set(stops.flatMap((stop) => getStopMission(stop) ?? []));
  const stage = findStageMission({ items, stops });

  return [
    ...(stage ? [stage] : []),
    ...[...kinds].map((kind) => ({ anchor: {}, kind, total: 1 })),
    ...outside.filter((pick) => !kinds.has(pick.kind)),
  ];
}

/** The kind offered longest ago comes first. */
function rankRotation(recentPicks: GoalMissionFacts["recentPicks"]): MissionKind[] {
  const age = (kind: MissionKind) => {
    const index = recentPicks.findIndex((picks) => picks.includes(kind));
    return index === -1 ? recentPicks.length : index;
  };

  return ROTATION.toSorted((first, second) => age(second) - age(first));
}

/** Both open practice on the learner's weak topics, so a day offers one of them. */
function withOnePractice(picks: readonly MissionPick[]): MissionPick[] {
  const practice = picks.find(({ kind }) => kind === "practice" || kind === "weakSpot");
  return picks.filter((pick) => pick === practice || !["practice", "weakSpot"].includes(pick.kind));
}

/**
 * A new lesson, the day's Review, mistakes when they pile up and what the day has of its own, then
 * work that takes turns.
 */
export function pickGoalMissions(facts: GoalMissionFacts): MissionPick[] {
  const candidates = listCandidates(facts);
  const find = (kind: MissionKind) => candidates.filter((pick) => pick.kind === kind);
  const lesson = [...find("finishChapter"), ...find("somethingNew")].slice(0, 1);

  const ranked = [
    ...lesson,
    ...find("review"),
    ...find("practiceMistakes"),
    ...DISTINCTIVE.flatMap((kind) => find(kind)),
    ...rankRotation(facts.recentPicks).flatMap((kind) => find(kind)),
  ];

  return withOnePractice([...new Set(ranked)]).slice(0, MISSIONS_A_DAY);
}
