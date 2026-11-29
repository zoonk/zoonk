import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { answerTimeZoneSchema } from "../learner/contract";
import { dayBlockRefSchema } from "./day-block";

export const setStudyBlockSkippedBodySchema = z
  .object({
    shownDate: z.iso.date(),
    skipRevision: uuidSchema()
      .nullable()
      .default(null)
      .describe("The block's skip revision when it was shown."),
    skipped: z.boolean().describe("True to skip the block for today, false to put it back."),
    target: z.discriminatedUnion("kind", [
      z
        .object({ blockId: uuidSchema(), kind: z.literal("block") })
        .strict()
        .meta({ id: "StudyBlockSkipTargetBlock" }),
      z
        .object({ kind: z.literal("ref"), ref: dayBlockRefSchema })
        .strict()
        .meta({ id: "StudyBlockSkipTargetRef" }),
    ]),
    timeZone: answerTimeZoneSchema,
  })
  .strict()
  .meta({ id: "StudyBlockSkipInput" });

export const studyBlockSkipResultSchema = z
  .discriminatedUnion("status", [
    z
      .object({ sessionId: uuidSchema(), status: z.literal("applied") })
      .strict()
      .meta({ id: "StudyBlockSkipApplied" }),
    z
      .object({ status: z.literal("settled") })
      .strict()
      .meta({ id: "StudyBlockSkipSettled" }),
    z
      .object({ status: z.literal("unchanged") })
      .strict()
      .meta({ id: "StudyBlockSkipUnchanged" }),
    z
      .object({ status: z.literal("changed") })
      .strict()
      .meta({ id: "StudyBlockSkipChanged" }),
    z
      .object({ status: z.literal("notSkippable") })
      .strict()
      .meta({ id: "StudyBlockSkipNotSkippable" }),
  ])
  .meta({ id: "StudyBlockSkipResult" });

type Body = z.infer<typeof setStudyBlockSkippedBodySchema>;

export type SetStudyBlockSkippedInput = Pick<Body, "skipRevision" | "skipped" | "timeZone"> & {
  target:
    | (Extract<Body["target"], { kind: "block" }> & { goalId?: string; shownDate?: string })
    | (Extract<Body["target"], { kind: "ref" }> & { goalId: string; shownDate: string });
};

export type SetStudyBlockSkippedResult =
  | z.infer<typeof studyBlockSkipResultSchema>
  | { status: "notFound" }
  | { status: "unauthorized" };
