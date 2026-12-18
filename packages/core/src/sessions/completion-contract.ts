import { type Milestone } from "@zoonk/db";
import { BELT_COLORS_ORDER, getBeltStartBrainPower } from "@zoonk/utils/belt-level";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  type OwnedCertificateFacts,
  unshownCertificatesSchema,
} from "../certificates/certificate-contract";
import { type CheckpointOutcome } from "../checkpoints/_utils/checkpoint-outcome";
import {
  type OnboardingMissionsView,
  onboardingMissionsSchema,
} from "../onboarding-missions/onboarding-missions-contract";
import { type GoalNext, goalNextSchema } from "../stops/goal-next-contract";
import { WEEKLY_ACTIVITIES } from "./brain-power";
import { type CompletionStory, completionStorySchema } from "./completion-story-contract";
import { missionSchema } from "./mission-contract";
import { type Mission } from "./missions";
import { MISSION_KINDS } from "./missions/catalog";
import { type HeldStart, studyNextHoldSchema } from "./next-hold-contract";
import { type Reached } from "./reached";
import { reachedSchema } from "./reached-schema";

export type CheckpointReviewAnswer = z.infer<typeof checkpointReviewAnswerSchema>;

type CheckpointResultView = CheckpointOutcome & { answers: CheckpointReviewAnswer[] };

export type StudyBlockCompletion = {
  blockId: string;
  brainPower: number;
  capsulesOpened: number;
  /** The one milestone the learner hasn't been shown yet, usually one the block earned, for a full-screen moment right after it. */
  ceremony: Milestone | null;
  certificates: OwnedCertificateFacts[];
  checkpoint: CheckpointResultView | null;
  completedMissions: Mission["kind"][];
  correct: number;
  finishedChapter: FinishedChapter | null;
  /** Null for a block outside a goal. */
  goalId: string | null;
  goalNext?: GoalNext;
  held: HeldStart | null;
  milestones: Milestone[];
  missions: Mission[];
  onboardingMissions: OnboardingMissionsView | null;
  /** Right minus wrong for net-scored swipe capsules; null for other blocks. */
  netScore: number | null;
  /** Only the settling request reports newly reached levels; retries report none. */
  reached: Reached;
  sessionId: string;
  topHyperdrive: number;
  story?: CompletionStory;
  total: number;
};

const idSchema = uuidSchema();
const countSchema = z.number().int().min(0);

const finishedChapterObjectSchema = z
  .object({ chapterId: idSchema, goalId: idSchema, title: z.string() })
  .meta({ id: "FinishedChapter" });

export type FinishedChapter = z.infer<typeof finishedChapterObjectSchema>;

export const finishedChapterSchema = finishedChapterObjectSchema
  .nullable()
  .meta({
    description:
      "The chapter this completion finished: it marked the chapter's last plan item done or tested out, outside a language. Its mind map is at GET /goals/{goalId}/chapters/{chapterId}/mind-map. Retries of the same completion return it again; null otherwise",
  });

export const activityBrainPowerSchema = z
  .int()
  .min(0)
  .meta({ description: "Brain Power earned by the activity." });

export const formattedAnswerSchema = z
  .string()
  .optional()
  .meta({
    description: "The correct numeric answer with its unit, in the notation of the question.",
  });

export const questionAnswerSchema = z
  .union([
    z.object({ selectedIndex: countSchema }),
    z.object({ selectedIndexes: z.array(countSchema) }),
    z.object({ isTrue: z.boolean() }),
    z.object({ dontKnow: z.literal(true) }),
    z.object({ matches: z.array(countSchema) }),
    z.object({ number: z.number() }),
    z.object({ text: z.string() }),
    z.object({ order: z.array(countSchema) }),
  ])
  .meta({ id: "StudyQuestionAnswer" });

export const missionMomentSchema = z
  .object({
    completed: z
      .array(z.enum(MISSION_KINDS))
      .meta({ description: "The day's missions this activity completed" }),
    missions: z
      .array(missionSchema)
      .meta({ description: "The day's missions as they stand after the activity" }),
  })
  .meta({
    description:
      "What an activity outside the day's blocks (a notebook practice, a pattern drill, a pronunciation round, a call, a question to the buddy) did to the day's missions, for the end of its screen. Null when it completed none.",
    id: "StudyMissionMoment",
  });

export type MissionMomentView = z.infer<typeof missionMomentSchema>;

/** What an activity outside the day's blocks did to the day's missions and the onboarding ones. */
export const activityMissionsShape = {
  missionMoment: missionMomentSchema.nullable(),
  onboardingMissions: onboardingMissionsSchema.nullable(),
};

export const milestoneSchema = z
  .object({
    beltStartBrainPower: z
      .number()
      .int()
      .nullable()
      .meta({
        description:
          "For a belt, the Brain Power it starts at, which the learner reached to earn it; null for other milestones",
      }),
    earnedAt: z.iso.datetime(),
    id: idSchema,
    key: z.string(),
    kind: z.enum(["badge", "belt", "glasses", "buddyStage"]),
    shownAt: z.iso.datetime().nullable(),
  })
  .meta({ id: "Milestone" });

export const checkpointReviewAnswerSchema = z
  .object({
    correctAnswer: questionAnswerSchema,
    explanation: z.string().nullable(),
    formattedAnswer: formattedAnswerSchema,
    givenAnswer: questionAnswerSchema
      .optional()
      .meta({
        description:
          "The learner's recorded answer in this block's question order. Absent for a blank or unavailable answer.",
      }),
    isCorrect: z.boolean(),
    itemId: idSchema,
    workedSteps: z
      .array(z.string())
      .meta({ description: "A math question's worked steps with the numbers it showed" }),
  })
  .meta({ id: "CheckpointReviewAnswer" });

const checkpointResultSchema = z.object({
  answers: z.array(checkpointReviewAnswerSchema),
  correct: countSchema,
  kind: z.enum(["boss", "finalBoss", "weekly"]),
  passMark: countSchema,
  passed: z.boolean(),
  total: countSchema,
  weeklyActivity: z.enum(WEEKLY_ACTIVITIES).optional(),
});

/** Lesson-player completion uses the same contract when the lesson belongs to a session block. */
export const studyBlockCompletionSchema = z
  .object({
    blockId: idSchema,
    brainPower: countSchema.meta({ description: "Brain Power earned by the block" }),
    capsulesOpened: countSchema,
    ceremony: milestoneSchema
      .nullable()
      .meta({
        description:
          "The one milestone the learner hasn't been shown yet, usually one this block earned (a new belt, the buddy's next stage, new glasses), until it's marked as shown; null when there's none",
      }),
    certificates: unshownCertificatesSchema,
    checkpoint: checkpointResultSchema
      .nullable()
      .meta({ description: "A checkpoint's result with each right answer and why" }),
    completedMissions: z
      .array(z.enum(MISSION_KINDS))
      .meta({ description: "The day's missions this block completed, in the day's order" }),
    correct: countSchema,
    finishedChapter: finishedChapterSchema,
    goalId: idSchema.nullable().meta({ description: "The block's goal; null outside one" }),
    goalNext: goalNextSchema
      .optional()
      .meta({ description: "What comes next in the goal after this block" }),
    held: studyNextHoldSchema,
    milestones: z.array(milestoneSchema),
    missions: z.array(missionSchema),
    netScore: z
      .number()
      .int()
      .nullable()
      .meta({
        description: "Right minus wrong, for net-scored (Cebraspe) swipe capsules and practice",
      }),
    onboardingMissions: onboardingMissionsSchema
      .nullable()
      .meta({
        description:
          "The learner's onboarding missions after this block; `finished` names those it finished",
      }),
    reached: reachedSchema.meta({
      description:
        "What the block took the learner to, for its moment to celebrate; nothing on a retry, which celebrates none of it again",
    }),
    sessionId: idSchema,
    story: completionStorySchema.optional(),
    topHyperdrive: countSchema,
    total: countSchema,
  })
  .meta({ id: "StudyBlockCompletion" });

export type StudyBlockCompletionView = z.infer<typeof studyBlockCompletionSchema>;

export type MilestoneView = z.infer<typeof milestoneSchema>;

function getMilestoneBeltStart({ key, kind }: Pick<Milestone, "key" | "kind">): number | null {
  const belt = BELT_COLORS_ORDER.find((color) => color === key);
  return kind === "belt" && belt ? getBeltStartBrainPower(belt) : null;
}

export function serializeMilestone(milestone: Milestone): MilestoneView {
  return {
    beltStartBrainPower: getMilestoneBeltStart(milestone),
    earnedAt: milestone.earnedAt.toISOString(),
    id: milestone.id,
    key: milestone.key,
    kind: milestone.kind,
    shownAt: milestone.shownAt?.toISOString() ?? null,
  };
}

/** Serializes instants as ISO timestamps and learner-local days as dates. */
export function serializeStudyBlockCompletion(
  completion: StudyBlockCompletion,
): StudyBlockCompletionView {
  return {
    ...completion,
    ceremony: completion.ceremony ? serializeMilestone(completion.ceremony) : null,
    milestones: completion.milestones.map((milestone) => serializeMilestone(milestone)),
  };
}
