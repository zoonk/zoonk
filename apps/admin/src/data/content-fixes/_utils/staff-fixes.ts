import { type Filter } from "@zoonk/db";

/** Fixes staff review. A company reviews the changes to its own content. */
export const STAFF_FIXES = { organizationId: { isNull: true } } satisfies Filter<"contentFixes">;

export const WAITING_STAFF_FIXES = {
  ...STAFF_FIXES,
  status: "proposed",
} satisfies Filter<"contentFixes">;
