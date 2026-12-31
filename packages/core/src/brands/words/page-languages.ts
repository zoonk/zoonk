import { db, matching, tables } from "@zoonk/db";
import { SUPPORTED_LOCALES, isValidLocale } from "@zoonk/utils/locale";
import { getZoonkCourseWhere } from "../directory/_utils/zoonk-courses";

/**
 * Every language a brand's page is read in, the company's main one first: the ones it chose, and the
 * ones Zoonk has a course about its products in. All of them for a brand no company set up, and none
 * for a page that was taken down.
 */
export async function listPageLanguages(organizationId: string): Promise<string[]> {
  const [site, courses] = await Promise.all([
    db.query.brandSites.findFirst({
      columns: { languages: true, removedAt: true },
      where: { organizationId },
    }),
    db
      .selectDistinct({ language: tables.courses.language })
      .from(tables.courses)
      .where(matching.courses({ ...getZoonkCourseWhere(), organizationId }))
      .orderBy(tables.courses.language),
  ]);

  return site?.removedAt
    ? []
    : [
        ...new Set([
          ...(site?.languages ?? []),
          ...courses.map(({ language }) => language).filter((language) => isValidLocale(language)),
          ...(site ? [] : SUPPORTED_LOCALES),
        ]),
      ];
}
