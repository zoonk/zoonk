import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../library/icons/lesson-icon-contract";
import { goalNumberSchema, lessonShareSchema } from "./goal-number-contract";

const countSchema = z.int().nonnegative();

const stageIdSchema = z
  .int()
  .positive()
  .meta({ description: "Names the stage in its goal. It never changes or goes to another stage" });

export const stageNumberSchema = z
  .int()
  .positive()
  .meta({ description: "Its place among the goal's stages that hold a lesson, from 1" });

const stageStateSchema = z
  .enum(["todo", "current", "done"])
  .meta({
    description:
      "`current`: it holds the next lesson of the path. `done`: every lesson is studied, known or skipped",
    id: "StageState",
  });

const knownSchema = z
  .boolean()
  .optional()
  .meta({
    description:
      "True when it's `done` without a lesson studied: the learner showed they already know all of it, by a test or by skipping its topic. Absent on every other stage",
  });

/** No stage is `current` while a closer is: the learner stands between the two. */
const stageCloserSchema = z
  .object({
    kind: z
      .enum(["trickster", "call"])
      .meta({
        description:
          "`trickster`: the Trickster's fight. `call`: a language goal's call, for a learner with Plus",
      }),
    planItemId: uuidSchema()
      .nullable()
      .meta({ description: "Opens its intro; null until the plan is saved" }),
    state: z
      .enum(["todo", "current", "done", "skipped"])
      .meta({
        description:
          "`current`: it's the next thing on the path. `skipped`: the learner passed it over or lost the fight, and it can still be played",
      }),
    stopKey: z.string().min(1).meta({ description: "Starts or skips it" }),
  })
  .meta({ id: "StageCloser" });

const closerSchema = stageCloserSchema
  .nullable()
  .meta({ description: "What comes after the stage, on a place of its own; null for most stages" });

const titleSchema = z
  .string()
  .meta({
    description:
      "The chapter's title when the goal gives it one stage, otherwise what this part of the chapter is about. The topic's title until its lessons are outlined, which several stages can share",
  });

const roadStageSchema = z
  .object({
    closer: closerSchema,
    id: stageIdSchema,
    known: knownSchema,
    number: stageNumberSchema,
    state: stageStateSchema,
    title: titleSchema,
  })
  .meta({ id: "RoadStage" });

export const roadSchema = z
  .object({
    current: z
      .object({ id: stageIdSchema, number: stageNumberSchema })
      .nullable()
      .meta({
        description:
          "The stage the learner is in, or the one whose closer comes next. It can be outside `stages`. Null once nothing on the path is left",
      }),
    stages: z
      .array(roadStageSchema)
      .min(1)
      .meta({
        description:
          "In order, the ones around the learner or around the stage asked for. The goal ends right after them when the last one's `number` is `total`",
      }),
    total: z.int().positive().meta({ description: "How many stages the goal has" }),
  })
  .meta({ id: "Road" });

const stageFields = {
  askedOften: z
    .boolean()
    .optional()
    .meta({
      description:
        "True when the exam's own past papers ask its topic a lot. Absent on every other stage, and where they ask every topic as much",
    }),
  known: knownSchema,
  lessonsDone: countSchema.meta({ description: "Lessons studied or known" }),
  lessonsTotal: countSchema.meta({ description: "Without the skipped ones" }),
  picture: lessonIconSchema,
  subject: z
    .string()
    .nullable()
    .meta({
      description:
        "An exam's subject, or a module of a plan with several, only among all of a goal's stages; null otherwise",
    }),
  title: titleSchema,
};

export const goalStageSchema = z.object({
  ...stageFields,
  closer: closerSchema,
  id: stageIdSchema
    .nullable()
    .meta({ description: "Null for a quick explanation, which has no stages" }),
  number: stageNumberSchema
    .nullable()
    .meta({ description: "Null for a quick explanation, which has no stages" }),
  state: stageStateSchema,
});

const stageRowSchema = z
  .object({
    ...stageFields,
    closer: closerSchema,
    id: stageIdSchema,
    lastNumber: stageNumberSchema.meta({
      description:
        "Its own `number`, or the last stage's of a run: neighbors all done or all untouched that share a title, with nothing closing one before the next, are one row",
    }),
    number: stageNumberSchema,
    state: stageStateSchema,
  })
  .meta({ id: "GoalStageRow" });

export const goalStagesSchema = z
  .object({
    goalId: uuidSchema(),
    progress: goalNumberSchema,
    stages: z.array(stageRowSchema).meta({ description: "In path order" }),
    subjects: z
      .array(
        z.object({ name: z.string(), progress: lessonShareSchema }).meta({ id: "SubjectShare" }),
      )
      .meta({
        description:
          "An exam's subjects, or the modules of a plan with several, as `stages` names them; empty for a plan about one thing",
      }),
  })
  .meta({ id: "GoalStages" });

export type StageCloser = z.infer<typeof stageCloserSchema>;
export type Road = z.infer<typeof roadSchema>;
export type GoalStageView = z.infer<typeof goalStageSchema>;
export type GoalStageRow = z.infer<typeof stageRowSchema>;
export type GoalStages = z.infer<typeof goalStagesSchema>;
