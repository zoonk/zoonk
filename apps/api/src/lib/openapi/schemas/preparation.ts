import { EXAM_SCALES } from "@zoonk/core/exams/scoring/exam-scales";
import { writtenProjectionSchema } from "@zoonk/core/exams/scoring/written-points-contract";
import { skillStateCountsSchema } from "@zoonk/core/learner/contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const shareSchema = z.number().min(0).max(1);

/** The SAT's 1,600 tops every scale estimates use. */
const MAX_ESTIMATE = 1600;

export const estimatedScoreSchema = z
  .object({
    calibrated: z
      .boolean()
      .meta({ description: "Adjusted by official results other learners reported" }),
    high: z.number().min(0).max(MAX_ESTIMATE),
    low: z.number().min(0).max(MAX_ESTIMATE),
    mocks: z.int().min(1),
    scale: z
      .enum(["irt", "percent", ...EXAM_SCALES])
      .meta({
        description:
          "percent correct, the exam's item response theory scale (ENEM), or the exam's own scale: ap 1 to 5, sat 400 to 1600, toefl bands 1 to 6 in half bands",
      }),
  })
  .meta({ id: "EstimatedScore" });

const componentsSchema = z
  .object({
    coverage: z.object({
      heaviest: z
        .object({ studiedSkills: z.int().min(0), totalSkills: z.int().min(0), value: shareSchema })
        .meta({
          description:
            "The goal's globally heavier part (its hardest and most asked skills) and the share of it studied. Solid eligibility uses this goal-level coverage with the goal's quality evidence; it caps `stage`, never the weighted `value`",
        }),
      studiedSkills: z.int().min(0),
      totalSkills: z.int().min(0),
      value: shareSchema.meta({
        description:
          "Share of the goal studied, each skill counting by the exam's weight on it and how hard it is",
      }),
    }),
    mastery: z
      .object({
        answered: z.int().min(0),
        correct: z.int().min(0),
        evidence: z
          .number()
          .min(0)
          .meta({ description: "How many answers the weighted ones are worth as evidence" }),
        supported: shareSchema
          .nullable()
          .meta({
            description:
              "The share right the answers support (Wilson's lower bound), the value to show for this part. Preparation counts each section's own, from its answers",
          }),
        value: shareSchema
          .nullable()
          .meta({
            description:
              "Accuracy on questions never seen before, each answer counting by its skill's importance. Null until a section has the few answers mastery needs, which a few practice questions give",
          }),
      })
      .meta({
        description:
          "Read from the answers in positively weighted sections (`sections`) with enough of them to count mastery: a few answers spread over many subjects count in none yet, and zero-weight sections do not contribute",
      }),
    mocks: z
      .object({
        activity: z.enum(["fullReview", "mockExam", "trickster"]).optional(),
        kind: z
          .enum(["fullReviews", "mockExams", "weeklyChallenges"])
          .meta({
            description:
              "fullReviews: an exam goal whose plan has no mock exams (free) counts its all-topic tests in the exam's format (study blocks with `fullReview`), which its plan gives it where a mock would come. weeklyChallenges: another goal counts the Trickster's fights (the name is kept from an older plan)",
          }),
        taken: z.int().min(0),
        value: shareSchema.nullable().meta({ description: "Recent results" }),
      })
      .meta({
        description:
          "The fourth part: an exam goal's mock exams (or its full reviews when its plan has no mocks), or another goal's Trickster fights (it has no exam to rehearse). Preparation stays under 75% until one is taken, never for a test the learner's plan can't take",
      }),
    retention: z.object({
      studiedSkills: z.int().min(0),
      value: shareSchema
        .nullable()
        .meta({ description: "How much of what was studied is still remembered" }),
    }),
  })
  .meta({ id: "PreparationComponents" });

export const goalPreparationResponseSchema = z
  .object({
    areas: z.array(
      z.object({
        areaId: z.string(),
        needsPractice: z.boolean(),
        preparation: shareSchema,
        skills: skillStateCountsSchema,
        title: z.string(),
      }),
    ),
    components: componentsSchema,
    estimatedScore: estimatedScoreSchema
      .nullable()
      .meta({
        description:
          "Only for an exam goal once its last three mock exams hold at least 30 questions and not one subject alone, always a range and always an estimate. Null before that, including after a mock (components.mocks.taken > 0): more mocks of the whole exam or half of it bring the estimate, unless `estimatesScore` is false",
      }),
    estimatesScore: z
      .boolean()
      .optional()
      .meta({
        description:
          "Whether mock exams can bring an estimated score. False for an exam goal that prepares only some of the exam's subjects, whose mocks never speak for the whole exam: show nothing about a score still to come, `writtenProjection`'s empty `objective` included. Absent means true",
      }),
    goalId: uuidSchema(),
    sections: z
      .array(
        z.object({
          mastery: z
            .object({ answered: z.int().min(0), correct: z.int().min(0) })
            .nullable()
            .meta({
              description:
                "Its first answers to questions never seen before, once it has the few its preparation needs to count mastery; null before",
            }),
          preparation: shareSchema,
          section: z
            .string()
            .meta({ description: "As a syllabus subject's `areas` name it, such as Matemática" }),
          weight: shareSchema.meta({
            description:
              "Its normalized share of the exam score when exam shares are available, otherwise its share of the goal's skill importance. Sections outside an available exam share map count as zero; set-aside sections are excluded before normalization",
          }),
        }),
      )
      .meta({
        description:
          "Preparation in each section of the goal's skill graph, by the goal's rule on its own skills and answers with the goal's tests, which span every section: weighted by `weight`, they are `value`. Subjects the learner removed are excluded, including skills from finished lessons. Subjects left out for time, past basics or skipped bases still count. Without exam shares, skills without a section count as one more part. A syllabus subject's `preparation` is its sections' (`GET /v1/goals/{goalId}/syllabus`)",
      }),
    skills: skillStateCountsSchema,
    stage: z
      .enum(["starting", "building", "growing", "solid"])
      .meta({
        description:
          "The value's stage, capped at growing until the goal's globally heaviest skills have the evidence Solid needs (`components.coverage.heaviest` with the goal's quality evidence). It can stay growing at a value of 0.75 or more; use this stage rather than inferring Solid from the number",
      }),
    value: shareSchema.meta({
      description:
        "Preparation: coverage times how well the studied part is known, in each section (`sections`), weighted by its normalized exam share when available, otherwise its skill importance. It sits within its contributing subjects, or is zero when none contributes. An exam goal's one number; other goals read their progress in lessons (the syllabus's `lessons`)",
    }),
    weakestAreaId: z.string().nullable(),
    writtenProjection: writtenProjectionSchema.optional(),
  })
  .meta({ id: "GoalPreparation" });
