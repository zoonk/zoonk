import { examDocumentSchema } from "../exams/exam-document";
import { pathChangeViewSchema } from "./plan-path-view-contract";

export const NOTICE_SOURCE = "notice";
export const BALANCED_LANGUAGE_SOURCE = "unitCallSkips";

export const planChangeSchema = pathChangeViewSchema
  .extend({ examDocument: examDocumentSchema })
  .meta({ id: "PlanChange" });
