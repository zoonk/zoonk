import { z } from "zod";
import { nextLevelOfferSchema } from "../../goals/next-level-offer-contract";
import { goalNumberSchema } from "../../plans/goal-number-contract";
import { goalStageSchema, roadSchema } from "../../plans/stage-contract";
import { examLineSchema } from "../../stops/exam-line-contract";
import { stopSchema } from "../../stops/goal-next-contract";
import { goalDaySchema } from "../goal-day-contract";

const stageWithStopsSchema = goalStageSchema
  .extend({
    stops: z
      .array(stopSchema)
      .meta({
        description:
          "Its lessons in path order, without the skipped ones, then an instrument's set to play. Its closer isn't one of them. A topic nobody outlined yet is one stop with no `lessonId`",
      }),
  })
  .meta({ id: "GoalStage" });

const coverSchema = z
  .enum(["stop", "examDay", "examOver", "rebuild", "finished"])
  .meta({
    description:
      "What the goal comes down to now. `stop`: `next`. `examDay`: the exam's eve or its day, with `exam.checklist`. `examOver`: its last day passed, and the learner hasn't chosen to keep studying (the `setFullCourse` plan change). `rebuild`: nothing can be studied until `rebuild` ends. `finished`: nothing on the path is left, with `finished`",
    id: "LearnCover",
  });

const quietRowSchema = z
  .object({
    kind: z
      .enum([
        "rebuild",
        "sourceChange",
        "uploadRequest",
        "examChoice",
        "focusTest",
        "mistakes",
        "returning",
        "pronunciation",
        "allowance",
      ])
      .meta({
        description:
          "`rebuild`, `sourceChange`, `uploadRequest`, `examChoice` and `focusTest`: the field of that name. `mistakes`: the goal's own mistakes from earlier days, and `returning`: a lesson that came back, both in `stop`. `pronunciation`: sounds of the goal's language due for practice. `allowance`: few free lessons are left, in `allowance`",
      }),
    stop: stopSchema.nullable().meta({ description: "Null when the kind isn't a stop" }),
  })
  .meta({ id: "LearnQuietRow" });

export const learnViewSchema = goalDaySchema.extend({
  countdown: examLineSchema,
  cover: coverSchema,
  finished: z
    .object({
      fights: z
        .array(stopSchema)
        .meta({
          description: "The Trickster's fights the learner lost or put off, still to win, in order",
        }),
      offer: nextLevelOfferSchema.nullable(),
    })
    .nullable()
    .meta({ description: "Set once nothing on the path is left to do" }),
  next: stopSchema
    .nullable()
    .meta({
      description:
        "What comes next: one under way, then a mock the learner dated, then a long task that's due, then the day's review once it's due, then the path's first stop to do. A lesson that can't start now keeps its place and says why in `hold` or `wait`. One with no `lessonId` isn't outlined: `POST /goals/{goalId}/next/preparations` asks for it. Null once nothing is left to do",
    }),
  progress: goalNumberSchema
    .nullable()
    .meta({ description: "How much of the goal is done. Null for a quick explanation" }),
  quiet: quietRowSchema
    .nullable()
    .meta({ description: "The one thing worth offering beside what's next; null without any" }),
  road: roadSchema.nullable().meta({ description: "Null for a quick explanation" }),
  stage: stageWithStopsSchema
    .nullable()
    .meta({
      description:
        "The stage the learner is in, whatever `next` is; null once nothing on the path is left",
    }),
});

/** A stage the learner picked on the road or among all of them. */
export const pickedStageSchema = z
  .object({
    lessonStatus: goalDaySchema.shape.lessonStatus,
    road: roadSchema.meta({ description: "The stages around the one asked for" }),
    stage: stageWithStopsSchema,
  })
  .meta({ id: "PickedStage" });

export type LearnView = z.infer<typeof learnViewSchema>;
export type LearnCover = z.infer<typeof coverSchema>;
export type LearnQuietRow = z.infer<typeof quietRowSchema>;
export type PickedStage = z.infer<typeof pickedStageSchema>;
export type StageWithStops = z.infer<typeof stageWithStopsSchema>;
