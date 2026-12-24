import { getCompanyPath } from "./company-paths";

/** What zoonk.com has, for whoever gives courses at a company. */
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
