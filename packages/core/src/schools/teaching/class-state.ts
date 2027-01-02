import { z } from "zod";

/** What became of a class: `planned` until somebody says. */
export const classStateSchema = z.enum(["planned", "skipped", "taught"]).meta({ id: "ClassState" });

/** Where a plan is with whoever reads the plans. */
export const planReviewStateSchema = z
  .enum(["approved", "asked", "sent"])
  .meta({ id: "PlanReviewState" });
