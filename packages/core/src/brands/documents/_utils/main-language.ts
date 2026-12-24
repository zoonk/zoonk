import "server-only";
import { prisma } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { findTeamsLanguage } from "../../../teams/company/first-language";

/** The first language of a company's page, or the one most of its people work in. */
export async function getMainLanguage(organizationId: string): Promise<string> {
  const [site, language] = await Promise.all([
    prisma.brandSite.findUnique({ select: { languages: true }, where: { organizationId } }),
    findTeamsLanguage(organizationId),
  ]);

  return language ?? site?.languages[0] ?? DEFAULT_LOCALE;
}
