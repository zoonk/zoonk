"use server";

import { markMilestoneShown } from "@zoonk/core/milestones/list-milestones";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

export async function markMilestoneShownAction(milestoneId: Unchecked<string>): Promise<void> {
  if (isUuid(milestoneId)) {
    await markMilestoneShown(milestoneId);
  }
}
