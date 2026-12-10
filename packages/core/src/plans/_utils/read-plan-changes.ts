import "server-only";
import { type PlanChange } from "@zoonk/db";

export type PlanChangeRow = Pick<
  PlanChange,
  "createdAt" | "id" | "kind" | "payload" | "reason" | "status"
>;
