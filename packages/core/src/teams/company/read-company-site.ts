import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";
import { countOnceToday } from "../../brands/_utils/daily-count";
import { companyAddress } from "../../brands/pages/address";
import { isSharedDomain } from "../../brands/pages/company-email";
import { readBrandIcon } from "../../brands/pages/read-brand-icon";
import { readBrandSite } from "../../brands/pages/read-brand-site";
import { optimizeImage } from "../../images/optimize-image";
import { uploadImage } from "../../images/upload-image";
import { readAccount } from "../joining/_utils/read-account";

/** Sites somebody may have us read in a day. Each is a few requests to a public website. */
const MOST_SITES = 20;
const LOGO_EDGE = 256;

const HEX_COLOR = /^#[\da-f]{6}$/iu;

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

async function storeLogo({
  bytes,
  domain,
}: {
  bytes: Uint8Array;
  domain: string;
}): Promise<string | null> {
  const { data: image } = await optimizeImage({ image: bytes, maxEdge: LOGO_EDGE });

  const stored =
    image && (await uploadImage({ fileName: `teams/sites/${domain}/logo.webp`, image }));

  return stored?.data ?? null;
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

  const { description = null, iconUrl, siteName, themeColor, url } = reading.site;
  const icon = await readBrandIcon({ iconUrl, url });
  const logo = icon && (await storeLogo({ bytes: icon.bytes, domain }));

  const theme = themeColor && HEX_COLOR.test(themeColor) ? themeColor.toLowerCase() : null;

  // Only what we stored for them is ever shown as a logo, whatever they send when they open the company.
  await prisma.verification.create({
    data: {
      expiresAt: new Date(Date.now() + MS_PER_DAY),
      identifier: lookKey({ domain, userId }),
      value: JSON.stringify({ logo }),
    },
  });

  return {
    color: icon?.color ?? theme,
    description,
    domain,
    logo,
    name: siteName ?? toName(domain),
  };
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
