import { examChoiceViewSchema } from "@zoonk/core/exams/choices/exam-choice-contract";
import { examDocumentSchema } from "@zoonk/core/exams/exam-document-schema";
import { LANGUAGE_ACTIVITY_TYPES } from "@zoonk/core/language/activities/language-activities";
import { languageAimViewSchema } from "@zoonk/core/language/aims/language-aim-schemas";
import { focusTestSummarySchema } from "@zoonk/core/learner/placement/focus-test-contract";
import { ownLevelSchema } from "@zoonk/core/learner/placement/placement-contract";
import { planChangeSchema } from "@zoonk/core/plans/plan-change-contract";
import { planCourseSchema } from "@zoonk/core/plans/plan-course-contract";
import {
  pathChangeViewSchema,
  planPathFieldsSchema,
} from "@zoonk/core/plans/plan-path-view-contract";
import { TOOL_CHOICES, TOOL_SYSTEMS } from "@zoonk/core/plans/plan-tools-contract";
import { MOCK_CADENCES, PRACTICE_AMOUNTS } from "@zoonk/core/plans/path/plan-state";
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
          "Only later phases use it; clients list it under More later instead of asking now",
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

export const planResponseSchema = z
  .object({
    ...planPathFieldsSchema.shape,
    access: z.object({
      callsRequirePlus: z
        .boolean()
        .optional()
        .meta({
          description:
            "Language goals only: whether the plan's calls (a unit's call, a phase's call) need a subscription. Absent for other goals",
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
    currentPhase: z.int().nullable(),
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
      mocks: z
        .object({
          cadence: z.enum(MOCK_CADENCES),
          turns: z
            .array(
              z.object({
                day: z
                  .int()
                  .positive()
                  .nullable()
                  .meta({ description: "The exam day whose paper it sits; null for a one-day exam" }),
                from: z.iso.date().meta({ description: "The learner-local day it's due from" }),
              }),
            )
            .meta({
              description:
                "Mock exams the learner dated, each due from its day until it's taken or skipped (taken ones included)",
            }),
        })
        .nullable()
        .meta({
          description:
            "Exam goals only: when mock exams come on their own (`setMockCadence`) and the ones the learner dated (`addMockTurns`); null for other goals",
        }),
      practice: z
        .object({
          amount: z.enum(PRACTICE_AMOUNTS),
          until: z.iso
            .date()
            .nullable()
            .meta({ description: "The last learner-local day it holds; null until changed" }),
        })
        .meta({
          description:
            "The practice that closes the learner's sets today (`setPractice`): off, less (every second set), usual or more (ten questions)",
        }),
      review: z
        .object({
          off: z.boolean(),
          until: z.iso
            .date()
            .nullable()
            .meta({ description: "The last learner-local day it holds; null until changed" }),
        })
        .meta({ description: "Whether the daily review is off today (`setReview`)" }),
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

export const planLinkResponseSchema = z
  .object({
    outline: z.object({
      estimatedMinutes: z
        .int()
        .nonnegative()
        .nullable()
        .describe("Total lesson minutes of the published course, or null without a course outline"),
      goalKind: z.enum(GoalKind),
      language: z.string(),
      lessons: z
        .int()
        .nonnegative()
        .describe(
          "Lessons in the published course, or the plan's public skill estimates when there is no course outline",
        ),
      phases: z.array(
        z
          .object({
            lessons: z
              .int()
              .nonnegative()
              .describe(
                "Phase weight in the skill graph. A lesson can teach several skills, so these weights need not add up to the course total",
              ),
            milestone: z.string().nullable(),
            name: z.string(),
          })
          .meta({ id: "PlanLinkOutlinePhasesInner" }),
      ),
      skillCount: z.int().min(0),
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
