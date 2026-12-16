import { resolveLibraryIdentities } from "../../identity/resolve-library-identity";
import { planGoalSkills, storeGoalSkills } from "../save-goal-skills";

export async function saveGoalSkills(input: Parameters<typeof planGoalSkills>[0]) {
  const groups = await planGoalSkills(input);

  const saved = await Promise.all(
    groups.map(async (group) =>
      storeGoalSkills({ group, resolutions: await resolveLibraryIdentities(group.plan.batch) }),
    ),
  );

  return Object.fromEntries(saved.flatMap((ids) => Object.entries(ids)));
}
