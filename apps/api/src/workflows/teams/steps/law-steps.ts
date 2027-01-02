import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import { settleLaws } from "@zoonk/core/teams/writing/settle-laws";
import {
  endGivingLaw,
  giveLaw,
  listWhoWaitsForLaw,
  planTestOfLaw,
  takeNextOfLaw,
} from "@zoonk/core/teams/writing/write-law";

export async function takeNextOfLawStep(course: Parameters<typeof takeNextOfLaw>[0]) {
  "use step";
  return takeNextOfLaw(course);
}

export async function planTestOfLawStep(course: Parameters<typeof planTestOfLaw>[0]) {
  "use step";
  return planTestOfLaw(course);
}

export async function settleLawsAfterStep(requestId: string) {
  "use step";
  return collectCourseContentTags(() => settleLaws(requestId));
}

export async function listWhoWaitsForLawStep(course: Parameters<typeof listWhoWaitsForLaw>[0]) {
  "use step";
  return listWhoWaitsForLaw(course);
}

export async function giveLawStep(company: Parameters<typeof giveLaw>[0]) {
  "use step";
  return giveLaw(company);
}

export async function endGivingLawStep(course: Parameters<typeof endGivingLaw>[0]) {
  "use step";
  return endGivingLaw(course);
}
