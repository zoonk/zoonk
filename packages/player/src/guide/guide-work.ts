import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { playedTurns } from "@zoonk/core/lesson-player/lesson-run";
import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import {
  type GuideTurn,
  type PracticeGuide,
} from "@zoonk/core/library/activities/guide/guide-contract";
import {
  type TurnWork,
  endsInGoal,
  readTurn,
} from "@zoonk/core/library/activities/guide/turn-progress";
import { type TaskSegment } from "@zoonk/learn/_components/task-header";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { z } from "zod";
import { type LessonPlayerAnswer, type PlayableLibraryStep } from "../lesson/lesson-player-types";

/** Where a practice's draft keeps the turns. */
export const GUIDE_WORK_KEY = "guide";

const guideWorkSchema = z.object({
  /** The furthest turn reached. */
  at: z.int().min(0),
  presses: z.record(z.string(), z.array(z.string())),
  shown: z.array(z.string()),
  /** What a field holds before it's sent. */
  typing: z.record(z.string(), z.string()),
});

export type GuideWork = z.infer<typeof guideWorkSchema>;

const NEW_GUIDE_WORK: GuideWork = { at: 0, presses: {}, shown: [], typing: {} };

export function turnWork(work: GuideWork, { id }: GuideTurn): TurnWork {
  return { presses: work.presses[id] ?? [], shown: work.shown.includes(id) };
}

/**
 * A draft's turns, open on the first one it doesn't finish: the lesson can be rewritten while the
 * learner is away, and a turn left behind can't be answered.
 */
export function readGuideWork(
  draft: Record<string, string> | undefined,
  { turns }: Pick<PracticeGuide, "turns">,
): GuideWork {
  const saved = guideWorkSchema.safeParse(parseJsonOrNull(draft?.[GUIDE_WORK_KEY] ?? "null"));

  if (!saved.success) {
    return NEW_GUIDE_WORK;
  }

  const reached = turns.slice(0, saved.data.at);
  const open = reached.findIndex((turn) => !readTurn(turn, turnWork(saved.data, turn)).isDone);

  return { ...saved.data, at: open === -1 ? Math.min(saved.data.at, turns.length - 1) : open };
}

export function toPlayedTurns({ turns }: PracticeGuide, work: GuideWork): ActivityAnswer {
  return {
    kind: "turns",
    turns: turns
      .filter(({ id }) => work.presses[id])
      .map((turn) => ({ id: turn.id, ...turnWork(work, turn) }))
      .map(({ id, presses, shown }) => ({ id, presses: [...presses], shown })),
  };
}

/** A finished practice opened again, from the answer it sent. */
export function fromPlayedTurns(
  { turns }: PracticeGuide,
  answer: Extract<ActivityAnswer, { kind: "turns" }>,
): GuideWork {
  return {
    at: turns.length - 1,
    presses: Object.fromEntries(answer.turns.map(({ id, presses }) => [id, presses])),
    shown: answer.turns.filter(({ shown }) => shown).map(({ id }) => id),
    typing: {},
  };
}

/** The practice's part of the lesson's progress: a segment a turn. */
export function guideSegments(
  { turns }: Pick<PracticeGuide, "turns">,
  { draft, segment }: { draft: Record<string, string> | undefined; segment: TaskSegment },
): TaskSegment[] {
  if (segment !== "current") {
    return turns.map(() => (segment === "ahead" ? "ahead" : "done"));
  }

  const { at } = readGuideWork(draft, { turns });

  return turns.map((_, index) => {
    if (index === at) {
      return "current";
    }

    return index < at ? "done" : "ahead";
  });
}

export type GuidedStep = Extract<PlayableLibraryStep, { kind: "activity" }> & {
  guide: PracticeGuide;
};

export function hasGuide(step: PlayableLibraryStep | null): step is GuidedStep {
  return step?.kind === "activity" && step.guide !== undefined;
}

type Draft = NonNullable<LessonPlace["draft"]>;

/**
 * Work left by an app from before guides: a tool with a goal opens on it, and a practice that's
 * asked in turns now starts over.
 */
export function openForGuide({ guide }: { guide?: PracticeGuide }, draft: Draft): Draft {
  const isStarted = draft.answer !== null || Object.keys(draft.work).length > 0;

  if (!guide || !isStarted || GUIDE_WORK_KEY in draft.work) {
    return draft;
  }

  if (!endsInGoal(guide)) {
    return { ...draft, answer: null, shown: 0, work: {} };
  }

  const work: GuideWork = { ...NEW_GUIDE_WORK, at: guide.turns.length - 1 };
  return { ...draft, work: { ...draft.work, [GUIDE_WORK_KEY]: JSON.stringify(work) } };
}

/** The notebook asks a goal on its own, with the tool it's reached on. */
export function hasTurnsOnly(step: PlayableLibraryStep): step is GuidedStep {
  return hasGuide(step) && !endsInGoal(step.guide);
}

/**
 * The step its guide plays now. The whole tool with a goal, and a practice answered without its
 * guide, are the lesson's own screen.
 */
export function getGuidedStep(
  step: PlayableLibraryStep | null,
  { answer, draft }: { answer?: LessonPlayerAnswer; draft?: Record<string, string> },
): GuidedStep | null {
  if (!hasGuide(step) || (answer && !playedTurns(answer))) {
    return null;
  }

  const move = step.guide.turns[readGuideWork(draft, step.guide).at]?.move;
  return move?.kind === "tool" && move.hasGoal ? null : step;
}
