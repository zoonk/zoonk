import "server-only";
import { getLocaleExampleSet } from "@/lib/public/examples/locale-example-sets";
import { type CheckpointView } from "@zoonk/core/checkpoints/checkpoint-contract";
import { getPassMark } from "@zoonk/core/checkpoints/checkpoint-rules";
import completionStories from "@zoonk/core/fixtures/completion-stories.json";
import { BRAIN_POWER_BONUS } from "@zoonk/core/sessions/brain-power";
import {
  type StudyBlockCompletionView,
  studyBlockCompletionSchema,
} from "@zoonk/core/sessions/completion-contract";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getDuelQuestions } from "./demo-duel-questions";

/**
 * The Trickster's fight that ends stage 2 of the plan about light, graded on the device. `won` opens
 * as the pass mark's last right answer decides it, so its next press finishes the fight and the
 * stage; either ends on `completions[correct]`, the result of the answers given.
 */
export type DemoDuelStory = {
  checkpoint: CheckpointView;
  completions: readonly StudyBlockCompletionView[];
  rightIndexes: readonly number[];
};

const BRAIN_POWER = BRAIN_POWER_BONUS.stageFight;
const BRAIN_POWER_PER_RIGHT_ANSWER = 2;
/** The stage the fight ends: the one the plan about light is in on Learn (`demo-plan-story.ts`). */
const STAGE = 2;
/** The next stage's lessons, as core's fixture has them. */
const NEXT_STAGE_LESSONS = 8;
const BLOCK_ID = "00000000-0000-4000-8000-000000000d01";

function getCompletion({
  correct,
  next,
  total,
}: {
  correct: number;
  /** The first chapter of the stage after this one. */
  next: string;
  total: number;
}): StudyBlockCompletionView {
  const passMark = getPassMark(total);
  const passed = correct >= passMark;
  const brainPower = passed ? BRAIN_POWER : correct * BRAIN_POWER_PER_RIGHT_ANSWER;
  const fixture = completionStories["duel-won"];

  return studyBlockCompletionSchema.parse({
    ...fixture,
    blockId: BLOCK_ID,
    brainPower,
    checkpoint: { ...fixture.checkpoint, correct, passMark, passed, total },
    correct,
    story: {
      ...fixture.story,
      beats: fixture.story.beats.map((beat) => ({
        ...beat,
        answered: total,
        badgeId: passed ? beat.badgeId : null,
        brainPower,
        completes: passed
          ? {
              ...beat.completes,
              next: { lessons: NEXT_STAGE_LESSONS, number: STAGE + 1, title: next },
              number: STAGE,
            }
          : null,
        correct,
        outcome: passed ? "won" : "lost",
        passMark,
      })),
      completionId: BLOCK_ID,
    },
    total,
  });
}

export async function getDuelStory({ won }: { won: boolean }): Promise<DemoDuelStory> {
  const [questions, locale] = await Promise.all([getDuelQuestions(), getAppLocale()]);
  const total = questions.length;
  const next = getLocaleExampleSet(locale).topic.chapters[2];

  const passMark = getPassMark(total);

  const checkpoint: CheckpointView = {
    blockId: BLOCK_ID,
    checklist: [],
    kind: "boss",
    mock: false,
    passMark,
    planItemId: null,
    questions: questions.map((item, index) => ({
      answered: won && index < passMark ? { blank: false, isCorrect: true } : null,
      capsuleKey: null,
      citation: null,
      context: null,
      drill: null,
      entry: null,
      format: "multipleChoice" as const,
      image: null,
      itemId: `00000000-0000-4000-8000-000000001e0${index}`,
      key: null,
      left: null,
      mistakeId: null,
      options: item.options,
      placement: false,
      question: item.question,
      quoted: false,
      right: null,
      select: 1,
      set: null,
      skillId: `00000000-0000-4000-8000-000000001f0${index}`,
      unit: null,
      visual: null,
    })),
    reinforcementLessons: 0,
    rematch: false,
    result: null,
    retry: null,
    reward: { badge: true, brainPower: BRAIN_POWER, glasses: null },
    sessionId: "00000000-0000-4000-8000-000000000d02",
    stage: STAGE,
    status: "active",
    timeLimitMinutes: null,
    title: null,
    trueFalseLabels: "trueFalse",
  };

  const completions = Array.from({ length: total + 1 }, (_, correct) =>
    getCompletion({ correct, next, total }),
  );

  return { checkpoint, completions, rightIndexes: questions.map((item) => item.right) };
}
