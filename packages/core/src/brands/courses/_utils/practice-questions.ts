import { type Filter } from "@zoonk/db";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";

/**
 * What practice and review ask about the skills a company's lesson teaches, besides the questions
 * its lessons' own screens ask, deleted ones included. An exam's and a passage's stay with theirs.
 */
export function practicedWith({
  organizationId,
  skillIds,
}: {
  organizationId: string;
  skillIds: string[];
}) {
  return {
    NOT: { steps: CURRENT_STEPS },
    examBlueprintId: { isNull: true },
    heldFor: { isNull: true },
    organizationId,
    setId: { isNull: true },
    skillId: { in: [...skillIds] },
  } satisfies Filter<"items">;
}
