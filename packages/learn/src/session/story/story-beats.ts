import { type OwnedCertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import {
  type CompletionStory,
  type StoryBeat as SavedBeat,
} from "@zoonk/core/sessions/completion-story-contract";
import { type Mission } from "@zoonk/core/sessions/missions";
import { type Reached } from "@zoonk/core/sessions/reached";
import { type SoundName } from "@zoonk/ui/lib/sounds";
import { getEndingBeat } from "../../checkpoints/duel-ending";
import { getCurrentMission } from "../../missions/onboarding-mission-links";
import { type OnboardingMissionFacts } from "./story-onboarding-mission";

/** The chapter a result finished, where the result carries no story of its block. */
type ChapterBeat = { id: string; kind: "chapter"; title: string };

/** A whole onboarding mission the result's write finished: its moment, in the day's missions' place. */
type OnboardingMissionBeat = OnboardingMissionFacts & { id: string; kind: "onboardingMission" };

export type StoryBeat = ChapterBeat | OnboardingMissionBeat | SavedBeat;

/** The beats that come before the day's missions: the task's own, the week, a level, Energy. */
const BEFORE_MISSIONS: ReadonlySet<StoryBeat["kind"]> = new Set([
  "done",
  "duelOutcome",
  "energy",
  "level",
  "missions",
  "week",
]);

/** One screen per mission a write finished, naming the one Today's row goes on to, never on a read. */
export function getOnboardingMissionBeats(
  onboardingMissions: OnboardingMissionsView | null | undefined,
): StoryBeat[] {
  if (!onboardingMissions) {
    return [];
  }

  const { finished, missions } = onboardingMissions;
  const following = getCurrentMission(onboardingMissions);

  return finished.flatMap((key) => {
    const mission = missions.find((item) => item.key === key);

    return mission
      ? [
          {
            id: `onboardingMission:${key}`,
            kind: "onboardingMission" as const,
            mission: key,
            next: following ? { mission: following.key, steps: following.total } : null,
            steps: mission.total,
          },
        ]
      : [];
  });
}

/** A finished mission's screen, after what the task earned and before its milestones. */
export function withOnboardingMissions(
  beats: StoryBeat[],
  onboardingMissions: OnboardingMissionsView | null | undefined,
): StoryBeat[] {
  const moments = getOnboardingMissionBeats(onboardingMissions);
  const at = beats.findIndex((beat) => !BEFORE_MISSIONS.has(beat.kind));
  const index = at === -1 ? beats.length : at;

  return moments.length === 0
    ? beats
    : [...beats.slice(0, index), ...moments, ...beats.slice(index)];
}

type DoneBeat = Extract<StoryBeat, { kind: "done" }>;

/** What a result earned, as the fields a result with no story of its own carries. */
type EarnedResult = {
  ceremony: { id: string; key: string; kind: string; shownAt?: string | null } | null;
  certificates: readonly OwnedCertificateFacts[];
  /** The block a call finished, when it didn't complete a stage. */
  finishedBlock?: Extract<StoryBeat, { kind: "block" }> | null;
  finishedChapter?: { chapterId: string; title: string } | null;
  /** Keeps its screens apart from another result's. */
  id: string;
  missions: { completed: Mission["kind"][]; missions: Mission[] } | null;
  /** The onboarding missions after the result's write: one it finished gets its screen. */
  onboardingMissions?: OnboardingMissionsView | null;
  reached: Reached;
  stageWon?: Extract<StoryBeat, { kind: "stageWon" }> | null;
  /** The week's rings, when the result made its day studied. */
  week?: Extract<StoryBeat, { kind: "week" }> | null;
};

/** What a result said before it carried a story, which a response from an older server still says. */
type LegacyResult = EarnedResult & {
  brainPower: number;
  correct: number;
  netScore: number | null;
  taskKind: DoneBeat["taskKind"];
  total: number;
};

type MilestoneBeat = Extract<StoryBeat, { kind: "milestone" }>;

function toMilestoneKind(kind: string): MilestoneBeat["milestoneKind"] | null {
  return kind === "belt" || kind === "buddyStage" || kind === "glasses" ? kind : null;
}

function getLegacyMilestone(ceremony: EarnedResult["ceremony"]): MilestoneBeat[] {
  const milestoneKind = ceremony ? toMilestoneKind(ceremony.kind) : null;

  if (!ceremony || !milestoneKind) {
    return [];
  }

  return [
    {
      id: `milestone:${ceremony.id}`,
      key: ceremony.key,
      kind: "milestone",
      milestoneId: ceremony.id,
      milestoneKind,
      shownAt: ceremony.shownAt ?? null,
    },
  ];
}

function getLegacyMissions({ id, missions }: Pick<EarnedResult, "id" | "missions">): StoryBeat[] {
  if (!missions || missions.completed.length === 0) {
    return [];
  }

  return [
    {
      completed: missions.completed,
      id: `missions:${id}`,
      kind: "missions",
      offered: missions.missions,
    },
  ];
}

/** What those fields earned, in the story's order: week, level, Energy, missions, milestone, certificates, chapter, block or stage. */
function getAwardBeats(result: EarnedResult): StoryBeat[] {
  const { finishedChapter, id, reached, week } = result;
  const ending = result.stageWon ?? result.finishedBlock;

  return [
    ...(week ? [week] : []),
    ...(reached.level ? [{ ...reached.level, id: `level:${id}`, kind: "level" as const }] : []),
    ...(reached.energy === null
      ? []
      : [{ id: `energy:${id}`, kind: "energy" as const, reached: reached.energy }]),
    ...getLegacyMissions(result),
    ...getLegacyMilestone(result.ceremony),
    ...result.certificates.map((certificate) => ({
      certificate,
      code: certificate.code,
      id: `certificate:${certificate.code}`,
      kind: "certificate" as const,
      shownAt: certificate.shownAt,
    })),
    ...(finishedChapter
      ? [
          {
            id: `chapter:${id}:${finishedChapter.chapterId}`,
            kind: "chapter" as const,
            title: finishedChapter.title,
          },
        ]
      : []),
    ...(ending ? [ending] : []),
  ];
}

/** The story an older response's fields tell, in the story's order. */
function getLegacyBeats(result: LegacyResult): StoryBeat[] {
  return [
    {
      brainPower: result.brainPower,
      correct: result.correct,
      id: `done:${result.id}`,
      kind: "done",
      netScore: result.netScore,
      stage: null,
      taskKind: result.taskKind,
      total: result.total,
    },
    ...getAwardBeats(result),
  ];
}

/** A new belt's screen already shows its first level, so that level gets no screen of its own. */
function isSaidByBelt(beat: StoryBeat, beats: readonly StoryBeat[]): boolean {
  return (
    beat.kind === "level" &&
    beats.some(
      (other) =>
        other.kind === "milestone" && other.milestoneKind === "belt" && other.key === beat.color,
    )
  );
}

/** A story's beats that get a screen, in the order they show. */
export function getShownBeats(beats: readonly StoryBeat[]): StoryBeat[] {
  return beats.filter((beat) => !isSaidByBelt(beat, beats));
}

/**
 * The screens that follow a result with a page of its own (a mock's report, a call's stars, a
 * test's score), which says what Done would.
 */
export function getEarnedBeats(result: EarnedResult): StoryBeat[] {
  return withOnboardingMissions(getShownBeats(getAwardBeats(result)), result.onboardingMissions);
}

/**
 * A result's screens in the order they show: core's story as it sent it, or the same story read
 * from the fields an older response has.
 */
function getStoryBeats({
  legacy,
  story,
}: {
  legacy: LegacyResult;
  story: CompletionStory | undefined;
}): StoryBeat[] {
  return getShownBeats(story?.beats ?? getLegacyBeats(legacy));
}

/** The one sound a story screen plays when Continue first opens it. */
export function getBeatSound(beat: StoryBeat): SoundName {
  switch (beat.kind) {
    case "done":
      return "done";
    case "duelOutcome":
      return getEndingBeat(beat.outcome === "won").sound;
    case "level":
    case "chapter":
    case "block":
    case "stageWon":
    case "nextLevel":
      return "level";
    case "energy":
    case "missions":
    case "onboardingMission":
    case "week":
      return "mission";
    case "milestone":
    case "certificate":
      return "fanfare";
    default:
      return beat satisfies never;
  }
}

type BlockResult = {
  blockId: string;
  brainPower: number;
  ceremony: LegacyResult["ceremony"];
  certificates: readonly OwnedCertificateFacts[];
  completedMissions: Mission["kind"][];
  correct: number;
  finishedChapter: LegacyResult["finishedChapter"];
  missions: Mission[];
  netScore: number | null;
  /** What the block's completion settled: a mission it finished plays its moment. */
  onboardingMissions?: OnboardingMissionsView | null;
  reached: Reached;
  story?: CompletionStory;
  total: number;
};

/** A session block's story. */
export function getBlockStoryBeats({
  result,
  taskKind,
}: {
  result: BlockResult;
  taskKind: DoneBeat["taskKind"];
}): StoryBeat[] {
  const beats = getStoryBeats({
    legacy: {
      ...result,
      id: result.blockId,
      missions: { completed: result.completedMissions, missions: result.missions },
      taskKind,
    },
    story: result.story,
  });

  return withOnboardingMissions(beats, result.onboardingMissions);
}

type LessonResult = {
  brainPower: number;
  ceremony: LegacyResult["ceremony"];
  certificates: readonly OwnedCertificateFacts[];
  finishedChapter: LegacyResult["finishedChapter"];
  onboardingMissions?: OnboardingMissionsView | null;
  reached: Reached;
  story?: CompletionStory;
  studyBlock: BlockResult | null;
};

/** A lesson's story: its session block's when it has one, else the lesson's own. */
export function getLessonStoryBeats({
  answers,
  lessonId,
  result,
}: {
  answers: { correct: number; total: number };
  lessonId: string;
  result: LessonResult;
}): StoryBeat[] {
  const block = result.studyBlock;

  if (block) {
    return getBlockStoryBeats({
      result: {
        ...block,
        correct: answers.correct,
        finishedChapter: block.finishedChapter ?? result.finishedChapter,
        onboardingMissions: block.onboardingMissions ?? result.onboardingMissions,
        story: block.story ?? result.story,
        total: answers.total,
      },
      taskKind: "learn",
    });
  }

  const beats = getStoryBeats({
    legacy: {
      brainPower: result.brainPower,
      ceremony: result.ceremony,
      certificates: result.certificates,
      correct: answers.correct,
      finishedChapter: result.finishedChapter,
      id: lessonId,
      missions: null,
      netScore: null,
      reached: result.reached,
      taskKind: "learn",
      total: answers.total,
    },
    story: result.story,
  });

  return withOnboardingMissions(beats, result.onboardingMissions);
}
