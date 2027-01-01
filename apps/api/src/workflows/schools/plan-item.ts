import {
  type PlannedUnit,
  type UnitSkills,
} from "@zoonk/core/library/official-units/school-unit-contract";
import { type WritingRun } from "@zoonk/core/schools/content/writing-run";
import { resolveIdentities } from "../_shared/library-identity";
import { keepOn } from "./keep-answer";
import { planUnitSkillsStep, planUnitStep, saveUnitSkillsStep } from "./steps/school-unit-steps";

export type Planned = { skills: UnitSkills; unit: PlannedUnit };

/** What the item asks, part by part, and the library's skills behind it. Every piece of it starts from them. */
export async function planItem({
  ids,
  input,
  saved,
}: Pick<WritingRun, "input" | "saved"> & { ids: readonly string[] }): Promise<Planned> {
  const keep = keepOn({ ids, saved });
  const unit = await keep("unit", (at) => planUnitStep(input, at));

  const skills = await keep("skills", async (at) => {
    const planned = await planUnitSkillsStep({ input, unit });
    const resolutions = await resolveIdentities(planned.batch);
    return saveUnitSkillsStep({ resolutions, skills: planned, unit }, at);
  });

  return { skills, unit };
}

/** What everything stored about an item says of it: which one it is, and its skills. */
export function toStoredSkills({
  code,
  itemId,
  planned: { skills, unit },
}: Pick<WritingRun, "code" | "itemId"> & { planned: Planned }) {
  return { itemSkills: skills.itemSkills, items: { ids: { [code]: itemId } }, unit };
}
