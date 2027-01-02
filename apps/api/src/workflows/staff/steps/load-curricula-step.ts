import { type CurriculaRequest, runCurriculaLoad } from "@zoonk/core/staff/load-curricula";

export async function loadCurriculaStep(request: CurriculaRequest): Promise<void> {
  "use step";

  await runCurriculaLoad(request);
}
