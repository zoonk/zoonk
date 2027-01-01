import "server-only";
import { listCompanyFonts } from "./company-fonts";
import { findCompanyWebsite } from "./company-website";
import { listFontIds } from "./get-company-look";
import { keepWebsiteLook } from "./keep-website-look";
import { type LookReading } from "./look-reading";
import { readWebsiteLook } from "./read-website-look";

/**
 * For the API's internal route, whose caller already authorized it for this company. It keeps the
 * website's typefaces and publishes nothing.
 */
export async function readCompanyLook(organizationId: string): Promise<LookReading> {
  const site = await findCompanyWebsite(organizationId);
  const read = site && (await readWebsiteLook(site));

  if (!read) {
    return { status: "unreadable" };
  }

  const look = await keepWebsiteLook({ organizationId, read });
  const fonts = await listCompanyFonts({ ids: listFontIds(look), organizationId });
  return { fonts, look, status: "read" };
}
