import "server-only";
import { db } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";

export async function getMainLanguage(organizationId: string): Promise<string> {
  const site = await db.query.brandSites.findFirst({
    columns: { languages: true },
    where: { organizationId },
  });

  return site?.languages[0] ?? DEFAULT_LOCALE;
}
