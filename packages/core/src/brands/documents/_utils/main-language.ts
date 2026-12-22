import "server-only";
import { prisma } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";

export async function getMainLanguage(organizationId: string): Promise<string> {
  const site = await prisma.brandSite.findUnique({
    select: { languages: true },
    where: { organizationId },
  });

  return site?.languages[0] ?? DEFAULT_LOCALE;
}
