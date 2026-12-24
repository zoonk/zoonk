import "server-only";
import { listOf, prisma } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";

export async function getMainLanguage(organizationId: string): Promise<string> {
  const site = await prisma.orm.public.BrandSite.where({ organizationId })
    .select("languages")
    .first();

  return listOf(site?.languages ?? null)[0] ?? DEFAULT_LOCALE;
}
