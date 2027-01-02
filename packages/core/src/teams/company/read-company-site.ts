import "server-only";
import { db, desc, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";
import { countOnceToday } from "../../brands/_utils/daily-count";
import { type Logo } from "../../brands/logo/draw-logo";
import { findBrandLogo } from "../../brands/logo/find-brand-logo";
import { readIconColor, readThemeColor } from "../../brands/logo/logo-color";
import { companyAddress } from "../../brands/pages/address";
import { isSharedDomain } from "../../brands/pages/company-email";
import { readBrandSite } from "../../brands/pages/read-brand-site";
import { uploadImage } from "../../images/upload-image";
import { readAccount } from "../joining/_utils/read-account";

const MOST_SITES = 20;

export type CompanySite = {
  color: string | null;
  description: string | null;
  domain: string;
  logo: string | null;
  name: string;
};

const siteLookSchema = z.object({ logo: z.string().nullable() });

function lookKey({ domain, userId }: { domain: string; userId: string }): string {
  return `teams-site:${userId}:${domain}`;
}

function toName(domain: string): string {
  return (domain.split(".")[0] ?? domain)
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

async function storeLogo({ image }: Logo, domain: string): Promise<string | null> {
  const { data } = await uploadImage({ fileName: `teams/sites/${domain}/logo.webp`, image });
  return data ?? null;
}

export async function readCompanySite(typed: string): Promise<CompanySite | null> {
  const account = await readAccount();
  const address = companyAddress(typed.split("@").at(-1) ?? "");

  if (!account || !address || isSharedDomain(address.domain)) {
    return null;
  }

  const { id: userId } = account;

  const counted = await db.transaction((tx) =>
    countOnceToday(tx, { key: `teams-sites:${userId}`, limit: MOST_SITES }),
  );

  if (!counted) {
    return null;
  }

  const reading = await readBrandSite(address.domain);

  const { domain } = address;

  if (reading.status === "unreachable") {
    return { color: null, description: null, domain, logo: null, name: toName(domain) };
  }

  const { description = null, siteName, url } = reading.site;
  const { logo: found, themeColor } = await findBrandLogo(url);
  const logo = found && (await storeLogo(found, domain));
  const color = (found && (await readIconColor(found.image))) ?? readThemeColor(themeColor);

  // Only what we stored for them is ever shown as a logo, whatever they send when they open the company.
  await db
    .insert(tables.verifications)
    .values({
      expiresAt: new Date(Date.now() + MS_PER_DAY),
      identifier: lookKey({ domain, userId }),
      value: JSON.stringify({ logo }),
    });

  return { color, description, domain, logo, name: siteName ?? toName(domain) };
}

export async function findReadLogo(key: {
  domain: string;
  userId: string;
}): Promise<string | null> {
  const row = await db.query.verifications.findFirst({
    orderBy: (look) => [desc(look.createdAt), desc(look.id)],
    where: { expiresAt: { gt: new Date() }, identifier: lookKey(key) },
  });

  const read = row ? siteLookSchema.safeParse(JSON.parse(row.value)) : null;
  return read?.data?.logo ?? null;
}
