import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { type Tested, hasPassed } from "../../../practice/situations";

/** Whether people may practice it as its page is now. One that isn't tested is never given, alone or in a course. */
export function isTested(situation: Tested & { page: unknown }): boolean {
  const page = practicePageSchema.safeParse(situation.page).data;
  return page !== undefined && hasPassed({ ...situation, page });
}
