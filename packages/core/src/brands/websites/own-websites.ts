import "server-only";
import { type BrandDocument, type TransactionClient, asc, db, desc, foundRow } from "@zoonk/db";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { readPathUnder, toPath } from "../../library/products/site-addresses";
import { DOCUMENT_USES } from "../documents/contract";

type Address = Pick<BrandDocument, "provedDomain" | "url">;

/** Whether the company showed this address is its own: under its page's domain, or a domain it proved. */
export function isOwnWebsite({ domain, website }: { domain: string | null; website: Address }) {
  const asked = website.url && toRegistrableDomain(website.url);
  return Boolean(asked) && (asked === domain || asked === website.provedDomain);
}

export type OwnWebsite = {
  id: string;
  isMain: boolean;
  /** What the company calls it, its address by default. */
  name: string;
  url: string;
};

/** The websites a company connected and showed are its own, the one its page was made from first. */
export async function listOwnWebsites(
  organizationId: string,
  client: TransactionClient = db,
): Promise<{ domain: string | null; websites: OwnWebsite[] }> {
  const { brandDocuments, domain } = foundRow(
    await client.query.organizations.findFirst({
      columns: { domain: true },
      where: { id: organizationId },
      with: {
        brandDocuments: {
          columns: { id: true, isMain: true, provedDomain: true, title: true, url: true },
          orderBy: (row) => [desc(row.isMain), asc(row.createdAt), asc(row.id)],
          where: { ...DOCUMENT_USES.product, archivedAt: { isNull: true }, origin: "site" },
        },
      },
    }),
  );

  return {
    domain,
    websites: brandDocuments.flatMap((website) =>
      website.url && isOwnWebsite({ domain, website })
        ? [{ id: website.id, isMain: website.isMain, name: website.title, url: website.url }]
        : [],
    ),
  };
}

/**
 * The connected website an address is on: the closest one when two hold it, such as a shop and its
 * French section. Another page of the main domain is the main website's. Null for an address that
 * isn't the company's.
 */
export function findWebsiteOf({
  domain,
  url,
  websites,
}: {
  domain: string | null;
  url: string;
  websites: readonly OwnWebsite[];
}): OwnWebsite | null {
  const [closest] = websites
    .filter((website) => readPathUnder({ base: website.url, url }) !== null)
    .toSorted((one, other) => toPath(other.url).length - toPath(one.url).length);

  return (
    closest ??
    (domain !== null && toRegistrableDomain(url) === domain
      ? (websites.find((website) => website.isMain) ?? null)
      : null)
  );
}
