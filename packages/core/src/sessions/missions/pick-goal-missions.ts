import { type PathItem } from "../../plans/path/path-items";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";
import { type GoalAgenda, type GoalStop, type StopKind } from "../../sets/set-contract";
import {
  FIRST_STEP_KINDS,
  type FirstStepKind,
  type MissionKind,
  type MissionPick,
} from "./catalog";

const MISSIONS_A_DAY = 3;
const MAX_CHAPTER_LESSONS = 2;

const STOP_MISSIONS: Readonly<Record<StopKind, MissionKind>> = {
  call: "call",
  essay: "essay",
  lesson: "somethingNew",
  mock: "mock",
  practice: "practice",
  review: "review",
  test: "practice",
  trickster: "challenge",
};

/** What only some sets hold, so it's offered whenever the open one does. */
const DISTINCTIVE: readonly MissionKind[] = ["challenge", "mock", "essay"];

const ROTATION: readonly MissionKind[] = [
  "practice",
  "pronunciation",
  "call",
  "askBuddy",
  "weakSpot",
];

export type GoalMissionFacts = {
  /** First steps the learner never took, such as their first question to the buddy. */
  firstStepsLeft: readonly FirstStepKind[];
  items: readonly PathItem[];
  next: GoalAgenda;
  /** Work outside the set that the learner can do today. */
  outside: readonly MissionPick[];
  /** The goal's earlier days, most recent first. */
  recentPicks: readonly (readonly MissionKind[])[];
};

function isLeft({ status }: Pick<GoalStop, "status">): boolean {
  return status === "active" || status === "later" || status === "todo";
}

export function listStopsLeft(next: GoalAgenda): GoalStop[] {
  return next.status === "set"
    ? [...next.set.stops, ...(next.review ? [next.review] : [])].filter((stop) => isLeft(stop))
    : [];
}

export function getStopMission(stop: Pick<GoalStop, "kind">): MissionKind {
  return STOP_MISSIONS[stop.kind];
}

/** A chapter the open set can finish: its last lessons, one or two of them, all in the set. */
function findChapterMission({
  items,
  stops,
}: {
  items: readonly PathItem[];
  stops: readonly GoalStop[];
}): MissionPick | null {
  const lessonIds = new Set(stops.flatMap((stop) => stop.lessonId ?? []));
  const left = items.filter((item) => item.status === "todo" && LEARN_KINDS.has(item.kind));
  const next = left.find((item) => item.lessonId && lessonIds.has(item.lessonId));

  if (!next?.chapterId) {
    return null;
  }

  const chapter = left.filter((item) => item.chapterId === next.chapterId);

  const inSet = chapter.flatMap(({ lessonId }) =>
    lessonId && lessonIds.has(lessonId) ? lessonId : [],
  );

  return inSet.length === chapter.length && chapter.length <= MAX_CHAPTER_LESSONS
    ? {
        anchor: { chapterId: next.chapterId, lessonIds: inSet },
        kind: "finishChapter",
        total: inSet.length,
      }
    : null;
}

function listCandidates({ items, next, outside }: GoalMissionFacts): MissionPick[] {
  const stops = listStopsLeft(next);
  const kinds = new Set(stops.map((stop) => getStopMission(stop)));
  const chapter = findChapterMission({ items, stops });

  return [
    ...(chapter ? [chapter] : []),
    ...[...kinds].map((kind) => ({ anchor: {}, kind, total: 1 })),
    ...outside.filter((pick) => !kinds.has(pick.kind)),
  ];
}

function getFirstStep(kind: MissionKind): FirstStepKind | undefined {
  return kind === "finishChapter" ? "somethingNew" : FIRST_STEP_KINDS.find((step) => step === kind);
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

/** A new lesson, the day's Review and what the day has of its own, then work that takes turns. */
export function pickGoalMissions(facts: GoalMissionFacts): MissionPick[] {
  const candidates = listCandidates(facts);
  const find = (kind: MissionKind) => candidates.filter((pick) => pick.kind === kind);
  const lesson = [...find("finishChapter"), ...find("somethingNew")].slice(0, 1);

  const ranked = [
    ...lesson,
    ...find("review"),
    ...DISTINCTIVE.flatMap((kind) => find(kind)),
    ...facts.firstStepsLeft.filter((kind) => kind !== "somethingNew").flatMap((kind) => find(kind)),
    ...rankRotation(facts.recentPicks).flatMap((kind) => find(kind)),
  ];

  return withOnePractice([...new Set(ranked)])
    .slice(0, MISSIONS_A_DAY)
    .map((pick) =>
      facts.firstStepsLeft.some((step) => step === getFirstStep(pick.kind))
        ? { ...pick, firstStep: true }
        : pick,
    );
}
