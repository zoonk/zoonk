import "server-only";
import { getListedCourseWhere, prisma } from "@zoonk/db";
import { getContentLocale } from "@zoonk/utils/locale";
import { cacheLife } from "next/cache";

async function getSitemapLanguages(): Promise<string[]> {
  "use cache";
  cacheLife("days");

  const languages = await prisma.orm.public.Course.where(getListedCourseWhere())
    .orderBy((course) => course.language.asc())
    .distinctOn("language")
    .select("language")
    .all();

  return languages
    .filter(({ language }) => getContentLocale(language) !== null)
    .map(({ language }) => language);
}

export async function getSitemapCourseWhere() {
  const languages = await getSitemapLanguages();
  return getListedCourseWhere((course) => course.language.in(languages));
}
