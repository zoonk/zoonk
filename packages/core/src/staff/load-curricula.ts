import "server-only";
import { type CurriculumSource } from "../schools/curricula/official-curricula";
import { getRepairActor } from "./_utils/repair-actor";

type CurriculaLoad =
  | { status: "forbidden" | "missingScope" | "unauthorized" }
  | { status: "ready" };

/** Whether this login may load an official curriculum for every school. */
export async function approveCurriculaLoad(target: {
  release: string | null;
  source: CurriculumSource;
}): Promise<CurriculaLoad> {
  const { actor, audit } = await getRepairActor({
    apply: true,
    event: "staff.load-curricula",
    target,
  });

  audit({ status: actor.status });
  return { status: actor.status };
}
