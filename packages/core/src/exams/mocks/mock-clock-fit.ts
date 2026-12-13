import { roundToTotal } from "@zoonk/utils/apportion";
import { type MockSectionPlan } from "./mock-plan";

export function fitToClock({
  sections,
}: {
  sections: readonly MockSectionPlan[];
}): MockSectionPlan[] {
  const minutes = roundToTotal(sections.map((section) => section.minutes));
  return sections.map((section, index) => ({ ...section, minutes: minutes[index] ?? 0 }));
}
