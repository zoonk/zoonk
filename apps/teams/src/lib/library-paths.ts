import { getCompanyPath } from "./company-paths";

export const LIBRARY_PATH = "/courses/library";
export const OWN_COURSES_PATH = "/settings/own-courses";

/** At the chapter somebody found, whose course opens. */
export function getLibraryCoursePath({
  chapterId,
  company,
}: {
  chapterId: string;
  company: string;
}): string {
  return getCompanyPath(company, `${LIBRARY_PATH}/${chapterId}`);
}

export function getShelfLanguagePath({ company, name }: { company: string; name: string }): string {
  const query = new URLSearchParams({ subject: name }).toString();
  return `${getCompanyPath(company, LIBRARY_PATH)}?${query}`;
}
