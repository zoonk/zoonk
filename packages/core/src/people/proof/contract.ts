import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type ProfileDate } from "../public/contract";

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

type JobRead = {
  ended: ProfileDate | null;
  isCurrent: boolean;
  started: ProfileDate | null;
  title: string;
};

/** A job somebody shows at a company, which its team hasn't answered yet. */
export type ClaimedJob = JobRead & {
  id: string;
  name: string;
  photoUrl: string | null;
  username: string;
};

/** The job as the team read it, and whether that's what the person did. */
export type ClaimedJobAnswer = JobRead & { didIt: boolean };
