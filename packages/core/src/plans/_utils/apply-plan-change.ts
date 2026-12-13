import "server-only";
import { type PlanContext } from "./plan-context";

export function isPlanReady(context: Pick<PlanContext, "state">): boolean {
  return context.state.graph.skills.length > 0;
}
