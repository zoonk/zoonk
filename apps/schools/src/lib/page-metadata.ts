import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { type SitePath, getAlternates } from "./alternates";

export async function getPageMetadata({
  href,
  ...page
}: Pick<Metadata, "description" | "title"> & { href: SitePath }): Promise<Metadata> {
  const locale = await getAppLocale();
  return { ...page, alternates: getAlternates({ href, locale }) };
}
