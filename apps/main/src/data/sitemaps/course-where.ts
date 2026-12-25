import "server-only";
import { db, getListedCourseWhere, matching, tables } from "@zoonk/db";
import { getContentLocale } from "@zoonk/utils/locale";
import { cacheLife } from "next/cache";

async function getSitemapLanguages(): Promise<string[]> {
  "use cache";
  cacheLife("days");

  const languages = await db
    .selectDistinct({ language: tables.courses.language })
    .from(tables.courses)
    .where(matching.courses(getListedCourseWhere()));

  return languages
    .filter(({ language }) => getContentLocale(language) !== null)
    .map(({ language }) => language);
}

export async function getSitemapCourseWhere() {
  return getListedCourseWhere({ language: { in: await getSitemapLanguages() } });
}
