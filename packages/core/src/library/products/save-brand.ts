import "server-only";
import { type Organization, db, foundRow, tables } from "@zoonk/db";
import { lockNames } from "../../brands/pages/address";
import { createOrFindByIdentity } from "../_utils/library-rows";
import { pickOrganizationSlug } from "./organization-slug";

export type ResearchedBrand = {
  description: string;
  domain: string;
  name: string;
  website: string;
};

export async function saveBrand(brand: ResearchedBrand): Promise<Organization> {
  const { row } = await createOrFindByIdentity({
    create: () =>
      db.transaction(async (tx) => {
        await lockNames(tx);

        return tx
          .insert(tables.organizations)
          .values({
            description: brand.description,
            domain: brand.domain,
            kind: "brand",
            name: brand.name,
            slug: await pickOrganizationSlug(tx, brand),
            website: brand.website,
          })
          .returning()
          .then(foundRow);
      }),
    findExisting: () => db.query.organizations.findFirst({ where: { domain: brand.domain } }),
  });

  return row;
}
