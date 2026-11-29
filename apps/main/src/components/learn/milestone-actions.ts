"use server";

import { markMilestoneShown } from "@zoonk/core/milestones/list-milestones";

export async function markMilestoneShownAction(milestoneId: string): Promise<void> {
  await markMilestoneShown(milestoneId);
}
