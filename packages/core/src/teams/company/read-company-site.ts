import "server-only";
import { prisma } from "@zoonk/db";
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

/** Sites somebody may have us read in a day. Each is a few requests to a public website. */
const MOST_SITES = 20;

export type CompanySite = {
  color: string | null;
  /** One line it says of itself. */
  description: string | null;
  domain: string;
  logo: string | null;
  name: string;
};

const siteLookSchema = z.object({ logo: z.string().nullable() });

function lookKey({ domain, userId }: { domain: string; userId: string }): string {
  return `teams-site:${userId}:${domain}`;
}

/** "finch-home.com" is "Finch Home" until its site says better. */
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

/** The website at an email's domain, or one somebody typed. Null when it isn't one company's. */
export async function readCompanySite(typed: string): Promise<CompanySite | null> {
  const account = await readAccount();
  const address = companyAddress(typed.split("@").at(-1) ?? "");

  if (!account || !address || isSharedDomain(address.domain)) {
    return null;
  }

  const { id: userId } = account;

  const counted = await prisma.$transaction((tx) =>
    countOnceToday(tx, { key: `teams-sites:${userId}`, limit: MOST_SITES }),
  );

  if (!counted) {
    return null;
  }

  const reading = await readBrandSite(address.domain);

  const { domain } = address;

  // One that doesn't answer still has a name in its address, to put right in one press.
  if (reading.status === "unreachable") {
    return { color: null, description: null, domain, logo: null, name: toName(domain) };
  }

  const { description = null, siteName, url } = reading.site;
  const { logo: found, themeColor } = await findBrandLogo(url);
  const logo = found && (await storeLogo(found, domain));
  const color = (found && (await readIconColor(found.image))) ?? readThemeColor(themeColor);

  // Only what we stored for them is ever shown as a logo, whatever they send when they open the company.
  await prisma.verification.create({
    data: {
      expiresAt: new Date(Date.now() + MS_PER_DAY),
      identifier: lookKey({ domain, userId }),
      value: JSON.stringify({ logo }),
    },
  });

  return { color, description, domain, logo, name: siteName ?? toName(domain) };
}

/** The logo we stored when this person had that site read. */
export async function findReadLogo(key: {
  domain: string;
  userId: string;
}): Promise<string | null> {
  const row = await prisma.verification.findFirst({
    orderBy: { createdAt: "desc" },
    where: { expiresAt: { gt: new Date() }, identifier: lookKey(key) },
  });

  const read = row ? siteLookSchema.safeParse(JSON.parse(row.value)) : null;
  return read?.data?.logo ?? null;
}
