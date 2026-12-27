import "server-only";
import {
  BrokenListError,
  type OfficialListStep,
  takeListStep,
} from "../schools/official-schools/keep-official-list";
import { getRepairActor } from "./_utils/repair-actor";

type SchoolsLoad =
  | ({ status: "ready" } & Awaited<ReturnType<typeof takeListStep>>)
  | { message: string; status: "broken" }
  | { status: "forbidden" | "missingScope" | "unauthorized" };

/**
 * One step of loading an official list of schools from the file on a staff person's computer. Reading what's known
 * and counting what would change need a read login, and writing needs the repair scope.
 */
export async function loadSchools(step: OfficialListStep): Promise<SchoolsLoad> {
  const { actor, audit } = await getRepairActor({
    apply: step.step === "finish" || (step.step === "keep" && step.apply),
    event: "staff.load-schools",
    target: { list: step.list, step: step.step },
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  try {
    const taken = await takeListStep(step);
    audit({ ...taken, status: "ready" });
    return { ...taken, status: "ready" };
  } catch (error) {
    if (error instanceof BrokenListError) {
      audit({ status: "broken" });
      return { message: error.message, status: "broken" };
    }

    throw error;
  }
}
