import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { profileDateSchema } from "../public/contract";

export const WORK_CODE_LENGTH = 6;

export const workEmailInputSchema = z
  .object({ email: z.email().meta({ description: "A person's own address at `companyDomain`" }) })
  .strict()
  .meta({ id: "WorkEmailInput" });

export const workEmailCodeSchema = z
  .object({
    expiresAt: z.iso.datetime(),
    id: uuidSchema().meta({ description: "Sent back with the code" }),
  })
  .meta({ id: "WorkEmailCode" });

export const workEmailProofInputSchema = z
  .object({
    code: z.string().regex(new RegExp(`^\\d{${WORK_CODE_LENGTH}}$`, "u")),
    email: z.email().meta({ description: "The address the code went to" }),
    id: uuidSchema(),
  })
  .strict()
  .meta({ id: "WorkEmailProofInput" });

export type WorkEmailProofInput = z.infer<typeof workEmailProofInputSchema>;

const claimedJobShape = {
  ended: profileDateSchema.nullable(),
  isCurrent: z.boolean(),
  started: profileDateSchema.nullable(),
  title: z.string(),
};

export const claimedJobSchema = z
  .object({
    ...claimedJobShape,
    id: uuidSchema(),
    name: z.string(),
    photoUrl: z.string().nullable(),
    username: z.string().meta({ description: "Their page is at `/@{username}`" }),
  })
  .meta({
    description: "A job somebody shows at this company, which its team hasn't answered yet",
    id: "ClaimedJob",
  });

export type ClaimedJob = z.infer<typeof claimedJobSchema>;

export const claimedJobAnswerSchema = z
  .object({
    ...claimedJobShape,
    didIt: z
      .boolean()
      .meta({ description: "False takes the company off the job. The person's own words stay" }),
  })
  .strict()
  .meta({ description: "The job as the team read it, and their answer", id: "ClaimedJobAnswer" });

export type ClaimedJobAnswer = z.infer<typeof claimedJobAnswerSchema>;
