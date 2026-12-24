import { type Filter, and } from "@zoonk/db";
import { isCurrentStep } from "../../../library/lessons/lesson-versions";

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
}): Filter<"Item"> {
  return (item) =>
    and(
      item.examBlueprintId.isNull(),
      item.mockOnly.eq(false),
      item.organizationId.eq(organizationId),
      item.setId.isNull(),
      item.skillId.in(skillIds),
      item.steps.none(isCurrentStep),
    );
}
