import "server-only";
import { getBrandLesson } from "@zoonk/core/brands/courses/get-brand-lesson";
import { getLessonPreview } from "@zoonk/core/brands/courses/lesson-preview";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { missing } from "./ready-or-missing";

/** The shared editor names a company by its id, which only somebody who works there gets from its address. */
async function getOrganizationId(address: string): Promise<string> {
  const mine = await getMyCompanies();
  return mine?.companies.find((company) => company.address === address)?.id ?? missing();
}

type OfLesson = { company: string; lessonId: string };

export async function getEditedLesson({ company, lessonId }: OfLesson) {
  const organizationId = await getOrganizationId(company);
  return { answer: await getBrandLesson({ lessonId, organizationId }), organizationId };
}

export async function getTriedLesson({ company, lessonId }: OfLesson) {
  const organizationId = await getOrganizationId(company);
  return { answer: await getLessonPreview({ lessonId, organizationId }), organizationId };
}
