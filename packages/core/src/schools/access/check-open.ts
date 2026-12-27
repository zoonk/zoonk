import { isForGrownUps } from "../places/grown-ups";
import { checkPlan } from "../plans/school-plan";
import { listAreasOff } from "../settings/tools";
import { type SchoolArea } from "./areas";
import { type ChangeCapability, refuse } from "./define-school-capability";
import { type SchoolFacts } from "./school-facts";
import { type SchoolTarget } from "./targets";

/** What a school has only because its students are children. */
const FOR_FAMILIES: ReadonlySet<SchoolArea> = new Set(["custody", "messages"]);

/**
 * Whether this is open at this school, whoever asks: its plan has it, the school didn't turn it off, and it's for the
 * people who study there. The menu and every read and change ask here, so they agree.
 */
export function checkOpen(
  { plan, settings }: Pick<SchoolFacts, "plan" | "settings">,
  asked: Parameters<typeof checkPlan>[1],
): ReturnType<typeof checkPlan> {
  const isAbsent =
    listAreasOff(settings).includes(asked.area) ||
    (FOR_FAMILIES.has(asked.area) && isForGrownUps(settings.place));

  return isAbsent ? "absent" : checkPlan(plan, asked);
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
