import { type SupportedLocale } from "@zoonk/utils/locale";
import { getCompanyPath } from "./company-paths";

export const LIBRARY_PATH = "/courses/library";
export const OWN_COURSES_PATH = "/settings/own-courses";

export const PART_PARAM = "part";
export const LANGUAGE_PARAM = "language";

/** `isChapter`: what somebody looked for is that chapter, so the page opens on it and not on the whole course. */
export function getLibraryCoursePath({
  chapterId,
  company,
  isChapter,
}: {
  chapterId: string;
  company: string;
  isChapter: boolean;
}): string {
  const path = getCompanyPath(company, `${LIBRARY_PATH}/${chapterId}`);
  return isChapter ? `${path}?${PART_PARAM}=chapter` : path;
}

/** Goes after a company's address. */
export function getLanguagePath(language: SupportedLocale): string {
  return `${LIBRARY_PATH}?${LANGUAGE_PARAM}=${language}`;
}
