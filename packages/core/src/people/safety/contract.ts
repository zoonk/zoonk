import { ReportReason } from "@zoonk/db/enums";
import { z } from "zod";
import { personSummarySchema } from "../public/contract";

const MAX_WORDS = 1000;

const words = z
  .string()
  .trim()
  .max(MAX_WORDS)
  .default("")
  .meta({ description: "What's wrong, in the reporter's own words" });

export const reportInputSchema = z
  .object({ reason: z.enum(ReportReason), words })
  .strict()
  .meta({ id: "ReportInput" });

export type ReportInput = z.infer<typeof reportInputSchema>;

export const reviewRequestInputSchema = z
  .object({ words })
  .strict()
  .meta({ id: "PageReviewRequestInput" });

export const blockedPeopleSchema = z
  .object({
    people: z.array(personSummarySchema.pick({ name: true, photoUrl: true, username: true })),
  })
  .meta({ id: "BlockedPeople" });
