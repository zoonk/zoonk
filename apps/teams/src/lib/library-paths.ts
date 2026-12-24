import { getCompanyPath } from "./company-paths";

export const LIBRARY_PATH = "/courses/library";
export const OWN_COURSES_PATH = "/settings/own-courses";

export function getLibraryChapterPath({
  chapterId,
  company,
}: {
  chapterId: string;
  company: string;
}): string {
  return getCompanyPath(company, `${LIBRARY_PATH}/${chapterId}`);
}

export function getShelfCoursePath({ company, name }: { company: string; name: string }): string {
  const query = new URLSearchParams({ subject: name }).toString();
  return `${getCompanyPath(company, LIBRARY_PATH)}?${query}`;
}
