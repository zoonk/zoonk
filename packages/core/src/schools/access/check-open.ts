import { checkPlan } from "../plans/school-plan";
import { listAreasOff } from "../settings/tools";
import { type ChangeCapability, refuse } from "./define-school-capability";
import { type SchoolFacts } from "./school-facts";
import { type SchoolTarget } from "./targets";

/**
 * Whether this is open at this school, whoever asks: its plan has it, and the school didn't turn it off. The
 * menu and every read and change ask here, so they agree.
 */
export function checkOpen(
  { plan, settings }: Pick<SchoolFacts, "plan" | "settings">,
  asked: Parameters<typeof checkPlan>[1],
): ReturnType<typeof checkPlan> {
  return listAreasOff(settings).includes(asked.area) ? "absent" : checkPlan(plan, asked);
}

/**
 * Once a plan is over, nothing of the school's changes. A lesson a student opened before that is still theirs
 * to finish.
 */
export function refuseReadOnly({
  asked,
  capability,
  school,
  target,
}: {
  asked: Parameters<typeof checkOpen>[1];
  capability: ChangeCapability;
  school: SchoolFacts;
  target: SchoolTarget;
}): void {
  const isUnderway = capability.isOwnWork && "work" in target;

  if (!isUnderway && checkOpen(school, asked) === "readOnly") {
    refuse("planEnded");
  }
}
