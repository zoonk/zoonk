import "server-only";
import { type CheckpointView } from "@zoonk/core/checkpoints/checkpoint-contract";
import completionStories from "@zoonk/core/fixtures/completion-stories.json";
import {
  type StudyBlockCompletionView,
  studyBlockCompletionSchema,
} from "@zoonk/core/sessions/completion-contract";
import { getExtracted } from "next-intl/server";

/**
 * A three-question challenge against the Trickster, graded on the device: the first option of each
 * question is the right one (the screen shows them in this order). `won` opens on its result.
 */
export type DemoDuelStory = {
  checkpoint: CheckpointView;
  completion: StudyBlockCompletionView;
  rightIndexes: readonly number[];
};

const PASS_MARK = 2;
const BRAIN_POWER = 150;
const BLOCK_ID = "00000000-0000-4000-8000-000000000d01";

type Question = { options: [string, string, string]; question: string; right: number };

async function getDuelQuestions(): Promise<Question[]> {
  const t = await getExtracted("marketing");

  return [
    {
      options: [
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "It spreads out like a wave",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "It always travels in a straight line",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "It can't pass through two slits",
        }),
      ],
      question: t({
        description:
          "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
        message: "What did the double-slit experiment show about light?",
      }),
      right: 0,
    },
    {
      options: [
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "A kind of electron",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "A packet of light's energy",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "A wave of sound",
        }),
      ],
      question: t({
        description:
          "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
        message: "What is a photon?",
      }),
      right: 1,
    },
    {
      options: [
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "The electron splits in two",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "Nothing changes",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "The wave pattern disappears",
        }),
      ],
      question: t({
        description:
          "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
        message: "What happens when you watch which slit each electron goes through?",
      }),
      right: 2,
    },
  ];
}

export async function getDuelStory({ won }: { won: boolean }): Promise<DemoDuelStory> {
  const questions = await getDuelQuestions();
  const total = questions.length;

  const checkpoint: CheckpointView = {
    blockId: BLOCK_ID,
    checklist: [],
    kind: "weekly",
    mock: false,
    nextPhase: null,
    passMark: PASS_MARK,
    phase: null,
    planItemId: null,
    questions: questions.map((item, index) => ({
      answered: won ? { blank: false, isCorrect: true } : null,
      capsuleKey: null,
      citation: null,
      context: null,
      drill: null,
      entry: null,
      format: "multipleChoice" as const,
      image: null,
      itemId: `demo-question-${index}`,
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
      skillId: `demo-skill-${index}`,
      unit: null,
      visual: null,
    })),
    reinforcementLessons: 0,
    rematch: false,
    result: won ? { correct: total, passed: true, total } : null,
    retry: null,
    reward: { badge: true, brainPower: BRAIN_POWER, glasses: null, phaseComplete: false },
    sessionId: "00000000-0000-4000-8000-000000000d02",
    status: won ? "completed" : "active",
    timeLimitMinutes: null,
    title: null,
    trueFalseLabels: "trueFalse",
    weeklyActivity: "trickster",
  };

  const fixture = completionStories["duel-won"];

  const completion = studyBlockCompletionSchema.parse({
    ...fixture,
    blockId: BLOCK_ID,
    brainPower: BRAIN_POWER,
    checkpoint: {
      ...fixture.checkpoint,
      correct: total,
      kind: "weekly",
      passMark: PASS_MARK,
      total,
    },
    correct: total,
    story: {
      ...fixture.story,
      beats: fixture.story.beats.map((beat) => ({
        ...beat,
        answered: total,
        brainPower: BRAIN_POWER,
        correct: total,
        passMark: PASS_MARK,
      })),
      completionId: BLOCK_ID,
    },
    total,
  });

  return { checkpoint, completion, rightIndexes: questions.map((item) => item.right) };
}
