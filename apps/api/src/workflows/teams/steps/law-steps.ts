import { openWrittenLaws } from "@zoonk/core/teams/required/keep-our-trainings";
import {
  closeLaw,
  giveLaw,
  listWhoGivesLaw,
  planNextOfLaw,
} from "@zoonk/core/teams/writing/write-law";

export async function planNextOfLawStep(course: Parameters<typeof planNextOfLaw>[0]) {
  "use step";
  return planNextOfLaw(course);
}

export async function openWrittenLawsStep(organizationId: string) {
  "use step";
  return openWrittenLaws(organizationId);
}

export async function closeLawStep(ask: Parameters<typeof closeLaw>[0]) {
  "use step";
  return closeLaw(ask);
}

export async function listWhoGivesLawStep(course: Parameters<typeof listWhoGivesLaw>[0]) {
  "use step";
  return listWhoGivesLaw(course);
}

export async function giveLawStep(company: Parameters<typeof giveLaw>[0]) {
  "use step";
  return giveLaw(company);
}
