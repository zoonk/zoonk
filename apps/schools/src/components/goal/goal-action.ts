"use server";

import { askSchoolNow } from "@zoonk/core/schools/access/run-school-capability";
import { type ClassGoal, seeClassGoal } from "@zoonk/core/schools/goal/class-goal";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

/** How far the class is right after a round, which the page it opened with can't know. */
export async function readClassGoalAction(classId: Unchecked<string>): Promise<ClassGoal | null> {
  const answer = isUuid(classId) ? await askSchoolNow(seeClassGoal, { classId }) : null;
  return answer?.status === "ready" ? answer.data : null;
}
