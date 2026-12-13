import { getPlanTabPathView } from "../../view-models/plan/get-plan-view";

export const EXAM_FIXTURE_DATE = new Date("2020-09-29T12:00:00Z");

export async function readPlanScreen() {
  const result = await getPlanTabPathView();
  return result.status === "ready" ? result.view.plan : null;
}
