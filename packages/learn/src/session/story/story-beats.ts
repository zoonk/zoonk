import { type OwnedCertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import {
  type CompletionStory,
  type StoryBeat,
} from "@zoonk/core/sessions/completion-story-contract";
import { type Mission } from "@zoonk/core/sessions/missions";
import { type Reached } from "@zoonk/core/sessions/reached";
import { type SoundName } from "@zoonk/ui/lib/sounds";
import { getEndingBeat } from "../../checkpoints/duel-ending";

export type { StoryBeat } from "@zoonk/core/sessions/completion-story-contract";

type DoneBeat = Extract<StoryBeat, { kind: "done" }>;

/** What a result earned, as the fields a result with no story of its own carries. */
type EarnedResult = {
  ceremony: { id: string; key: string; kind: string; shownAt?: string | null } | null;
  certificates: readonly OwnedCertificateFacts[];
  finishedChapter?: { chapterId: string; title: string } | null;
  /** Keeps its screens apart from another result's. */
  id: string;
  missions: {
    completed: Mission["kind"][];
    fullMeal: { bonus: number; paid: boolean };
    missions: Mission[];
  } | null;
  reached: Reached;
};

/** What a result said before it carried a story, which a response from an older server still says. */
type LegacyResult = EarnedResult & {
  brainPower: number;
  correct: number;
  netScore: number | null;
  seconds: number | null;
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
  if (!missions || (missions.completed.length === 0 && !missions.fullMeal.paid)) {
    return [];
  }

  return [
    {
      bonus: { amount: missions.fullMeal.bonus, paid: missions.fullMeal.paid },
      completed: missions.completed,
      id: `missions:${id}`,
      kind: "missions",
      offered: missions.missions,
    },
  ];
}

/** What those fields earned, in the story's order: level, Energy, missions, milestone, certificates, chapter. */
function getAwardBeats(result: EarnedResult): StoryBeat[] {
  const { finishedChapter, id, reached } = result;

  return [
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
            chapterId: finishedChapter.chapterId,
            id: `chapter:${id}:${finishedChapter.chapterId}`,
            kind: "chapter" as const,
            title: finishedChapter.title,
          },
        ]
      : []),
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
      seconds: result.seconds,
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
  return getShownBeats(getAwardBeats(result));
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

/** Whether a missions screen is the day's last mission landing, which is a peak of its own. */
export function isEveryMissionDone(beat: Extract<StoryBeat, { kind: "missions" }>): boolean {
  return beat.bonus.paid && beat.offered.every((mission) => mission.status === "done");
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
    case "setDone":
    case "nextLevel":
      return "level";
    case "energy":
    case "week":
      return "mission";
    case "missions":
      return isEveryMissionDone(beat) ? "level" : "mission";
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
  fullMeal: { bonus: number; paid: boolean };
  missions: Mission[];
  netScore: number | null;
  reached: Reached;
  story?: CompletionStory;
  total: number;
};

/** A session block's story; `seconds` is a lesson's own time, which an older block result lacks. */
export function getBlockStoryBeats({
  result,
  seconds = null,
  taskKind,
}: {
  result: BlockResult;
  seconds?: number | null;
  taskKind: DoneBeat["taskKind"];
}): StoryBeat[] {
  return getStoryBeats({
    legacy: {
      ...result,
      id: result.blockId,
      missions: {
        completed: result.completedMissions,
        fullMeal: result.fullMeal,
        missions: result.missions,
      },
      seconds,
      taskKind,
    },
    story: result.story,
  });
}

type LessonResult = {
  brainPower: number;
  ceremony: LegacyResult["ceremony"];
  certificates: readonly OwnedCertificateFacts[];
  finishedChapter: LegacyResult["finishedChapter"];
  reached: Reached;
  seconds: number;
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
        story: block.story ?? result.story,
        total: answers.total,
      },
      seconds: result.seconds,
      taskKind: "learn",
    });
  }

  return getStoryBeats({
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
      seconds: result.seconds,
      taskKind: "learn",
      total: answers.total,
    },
    story: result.story,
  });
}
