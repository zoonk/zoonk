import { type CurriculaRequest } from "@zoonk/core/staff/load-curricula";
import { loadCurriculaStep } from "./steps/load-curricula-step";

export function getCurriculaToken({ source }: Pick<CurriculaRequest, "source">): string {
  return `load-curricula:${source}`;
}

/** One step, since what a try already wrote is what the next one finds the same. */
export async function loadCurriculaWorkflow(request: CurriculaRequest): Promise<void> {
  "use workflow";

  await loadCurriculaStep(request);
}
