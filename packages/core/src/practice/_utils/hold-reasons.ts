import { type CompanyHold } from "../../teams/money/hold-for-company";

type NotHeld = Exclude<CompanyHold["status"], "held">;

export const HOLD_REASONS = {
  full: "full",
  off: "off",
  paused: "paused",
  personFull: "tooMany",
  unpaid: "noPlan",
} as const satisfies Record<NotHeld, string>;
