import { examChoiceViewSchema } from "@zoonk/core/exams/choices/exam-choice-contract";
import { examDocumentSchema } from "@zoonk/core/exams/exam-document-schema";
import { LANGUAGE_ACTIVITY_TYPES } from "@zoonk/core/language/activities/language-activities";
import { languageAimViewSchema } from "@zoonk/core/language/aims/language-aim-schemas";
import { focusTestSummarySchema } from "@zoonk/core/learner/placement/focus-test-contract";
import { ownLevelSchema } from "@zoonk/core/learner/placement/placement-contract";
import { MOCK_CADENCES, PRACTICE_AMOUNTS } from "@zoonk/core/plans/path/plan-state";
import { planChangeSchema } from "@zoonk/core/plans/plan-change-contract";
import { planCourseSchema } from "@zoonk/core/plans/plan-course-contract";
import {
  pathChangeViewSchema,
  planPathFieldsSchema,
} from "@zoonk/core/plans/plan-path-view-contract";
import { TOOL_CHOICES, TOOL_SYSTEMS } from "@zoonk/core/plans/plan-tools-contract";
import { planPlacementTestSchema } from "@zoonk/core/plans/plan-view-contract";
import { writtenPracticeSchema } from "@zoonk/core/plans/written-practice-contract";
import { GoalKind } from "@zoonk/db";
import { LANGUAGE_FOCUSES } from "@zoonk/utils/language-focus";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { planAreaSchema } from "./plan-areas";

const planToolSchema = z
  .object({
    choice: z
      .enum(TOOL_CHOICES)
      .nullable()
      .meta({
        description:
          "null until the learner answers: have (they have it), setup (a setup lesson comes first), none (no install, examples only)",
      }),
    essential: z
      .boolean()
      .meta({ description: "True when a chapter needs it to practice; false when it only helps" }),
    later: z
      .boolean()
      .meta({
        description:
          "Only later stages use it; clients list it under More later instead of asking now",
      }),
    name: z
      .string()
      .meta({ description: "Generic name, such as Spreadsheet (Google Sheets or Excel)" }),
    system: z
      .enum(TOOL_SYSTEMS)
      .nullable()
      .meta({ description: "The device the setup lesson is for; phone means no computer" }),
  })
  .meta({ id: "PlanTool" });

const untilSchema = z.iso
  .date()
  .nullable()
  .meta({ description: "The last learner-local day it holds; null until changed" });

const mockTurnSchema = z.object({
  day: z
    .int()
    .positive()
    .nullable()
    .meta({ description: "The exam day whose paper it sits; null for a one-day exam" }),
  from: z.iso.date().meta({ description: "The learner-local day it's due from" }),
});

const steeringMocksSchema = z
  .object({
    cadence: z.enum(MOCK_CADENCES),
    turns: z
      .array(mockTurnSchema)
      .meta({
        description: "Mock exams the learner dated and hasn't started yet, each due from its day",
      }),
  })
  .nullable()
  .meta({
    description:
      "Exam goals only: when mock exams come on their own (`setMockCadence`) and the ones the learner dated (`addMockTurns`); null for other goals",
  });

const steeringPracticeSchema = z
  .object({ amount: z.enum(PRACTICE_AMOUNTS), until: untilSchema })
  .meta({
    description:
      "The practice that closes the learner's blocks today (`setPractice`): off, less (every second block), usual or more (ten questions)",
  });

const steeringReviewSchema = z
  .object({ off: z.boolean(), until: untilSchema })
  .meta({ description: "Whether the daily review is off today (`setReview`)" });

export const planResponseSchema = z
  .object({
    ...planPathFieldsSchema.shape,
    access: z.object({
      callsRequirePlus: z
        .boolean()
        .optional()
        .meta({
          description:
            "Language goals only: whether the plan's unit calls need a subscription. Absent for other goals",
        }),
      mocksRequirePlus: z.boolean(),
    }),
    areas: z.array(planAreaSchema),
    buddyProposals: z
      .array(planChangeSchema)
      .optional()
      .meta({
        description:
          "Pending Buddy suggestions for this plan, including those from conversations the learner deleted",
      }),
    changes: z.array(pathChangeViewSchema),
    course: planCourseSchema
      .nullable()
      .meta({
        description: "The Library course the plan is built from, with its levels; null without one",
      }),
    examChoices: z
      .array(examChoiceViewSchema)
      .meta({
        description:
          "The exam's choices (ENEM's foreign language: English or Spanish), each with its options and the one the learner takes (null until picked), which POST /v1/goals/{goalId}/plan/exam-choices changes; the plan studies only the picked options. Empty without choices",
      }),
    examDocument: examDocumentSchema,
    focusTest: focusTestSummarySchema
      .nullable()
      .meta({
        description:
          "An exam goal's Focus test, for the plan's row and the reveal: open it with GET /v1/goals/{goalId}/placement. Null for other goals",
      }),
    goalId: uuidSchema(),
    hasNotice: z
      .boolean()
      .optional()
      .describe("Whether the exam has a source guide or the learner supplied test material."),
    languageAim: languageAimViewSchema.nullable(),
    languageFocus: z
      .enum(LANGUAGE_FOCUSES)
      .nullable()
      .optional()
      .meta({
        description:
          "Language goals not studied for a certificate only: `conversation` when the plan leans toward speaking with people, `balanced` when it gives every skill alike; the plan change `setLanguageFocus` changes it. Null for other goals",
      }),
    notice: z
      .enum(["reading", "usual"])
      .nullable()
      .meta({
        description:
          "An exam plan built before research read the exam's notice: reading while the reveal waits for that reading; usual once the wait ended without it (the plan follows the exam's usual structure and the reading arrives as a change to apply); null otherwise",
      }),
    ownLevel: ownLevelSchema
      .nullable()
      .meta({ description: "The level the learner gave; null when they didn't say" }),
    placementTest: planPlacementTestSchema.nullable().optional(),
    planId: uuidSchema(),
    ready: z.boolean().meta({ description: "False while the planner is building the plan" }),
    steering: z.object({
      difficultyBias: z.enum(["easier", "standard", "harder"]),
      lessonsStudied: z
        .int()
        .min(0)
        .meta({
          description:
            "Lessons of the plan the learner studied, not the ones placement skipped; ask how it's going only after the first",
        }),
      mocks: steeringMocksSchema,
      practice: steeringPracticeSchema,
      review: steeringReviewSchema,
      skippedActivities: z
        .array(z.enum(LANGUAGE_ACTIVITY_TYPES))
        .meta({ description: "Language practice left out of lessons; empty for other goals" }),
    }),
    tools: z
      .array(planToolSchema)
      .meta({
        description:
          "You'll use: the tools the plan's chapters use, essential first, with the learner's answer; empty when none do",
      }),
    writtenPractice: writtenPracticeSchema
      .nullable()
      .meta({
        description:
          "When the exam's written tests (an essay, a discursive test) are practiced, which the learner chooses; the total practice stays the same. Null for plans without written tests and for a test days away",
      }),
  })
  .meta({ id: "Plan" });

const planLinkTopicSchema = z
  .object({
    lessons: z.int().nonnegative().meta({ description: "Its lessons in the plan a newcomer gets" }),
    name: z.string(),
  })
  .meta({ id: "PlanLinkTopic" });

export const planLinkResponseSchema = z
  .object({
    outline: z.object({
      estimatedMinutes: z
        .int()
        .nonnegative()
        .describe("About how long `lessons` take, at a lesson's usual length"),
      goalKind: z.enum(GoalKind),
      language: z.string(),
      lessons: z
        .int()
        .nonnegative()
        .describe("Lessons in the plan a newcomer gets: the sum of `stages`' lessons"),
      stages: z
        .array(
          z
            .object({
              lessons: z.int().nonnegative(),
              topics: z
                .array(planLinkTopicSchema)
                .meta({ description: "Its topics in the order it teaches them" }),
            })
            .meta({ id: "PlanLinkStage" }),
        )
        .meta({
          description:
            "The plan's topics cut into numbered stages as a new plan's path is cut, the first stage first. A topic longer than a stage spans several",
        }),
      subject: z
        .object({ description: z.string().nullable(), title: z.string() })
        .nullable()
        .meta({ description: "The public course or exam, for the page's title and preview" }),
      targetLanguage: z.string().nullable(),
    }),
    owner: z
      .object({ goalId: uuidSchema() })
      .nullable()
      .meta({
        description: "Set only when the viewer made the plan, so the client shows their own plan",
      }),
  })
  .meta({ id: "PlanLink" });
