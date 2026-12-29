import { type ReportReason } from "@zoonk/db/enums";

/** The same words people report with. */
export const REPORT_REASONS = {
  impersonation: "Pretending to be someone",
  offensive: "Offensive",
  other: "Something else",
  spam: "Spam",
} satisfies Record<ReportReason, string>;
