import { examDocumentSchema } from "../exams/exam-document";
import { deepenCardSchema } from "./deepen-card-contract";
import { pathChangeViewSchema } from "./plan-path-view-contract";

export const NOTICE_SOURCE = "notice";
export const BALANCED_LANGUAGE_SOURCE = "unitCallSkips";

export const planChangeSchema = pathChangeViewSchema
  .extend({ deepen: deepenCardSchema.optional(), examDocument: examDocumentSchema })
  .meta({ id: "PlanChange" });
