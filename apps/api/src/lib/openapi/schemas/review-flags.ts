import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { staffApprovalField } from "./staff-approval";

export const reviewFlagPathParamsSchema = z
  .object({ flagId: uuidSchema().meta({ description: "Content review flag ID" }) })
  .meta({ id: "ReviewFlagPathParams" });

export const reviewFlagRewriteRequestSchema = z
  .object({ approval: staffApprovalField })
  .strict()
  .meta({ id: "ReviewFlagRewriteRequest" });

export const reviewFlagRewriteSchema = z
  .object({ runId: z.string().meta({ description: "The rewrite's workflow run" }) })
  .meta({ id: "ReviewFlagRewrite" });
