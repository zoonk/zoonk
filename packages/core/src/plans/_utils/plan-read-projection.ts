import "server-only";
import { type ExistingPlanItem } from "../path/plan-items";
import { type PlanContext } from "./plan-context";

export type PlanReadItem = Omit<ExistingPlanItem, "id"> & {
  facts?: unknown;
  id: string | null;
  key?: string;
};

export type PlanReadContext = Omit<PlanContext, "items"> & { items: PlanReadItem[] };
