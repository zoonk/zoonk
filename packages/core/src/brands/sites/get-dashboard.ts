import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type BrandRole } from "../team/roles";
import { siteTag } from "./get-site";

export type BrandDashboard = {
  company: {
    color: string | null;
    id: string;
    languages: string[];
    logo: string | null;
    name: string;
    slug: string;
  };
  person: { email: string; id: string; image: string | null; name: string; role: BrandRole };
  subscribed: boolean;
};

/** Whose dashboard this is and who opened it. */
export async function getBrandDashboard(
  organizationId?: string,
): Promise<BrandRefusal | (BrandDashboard & { status: "ready" })> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  cacheTag(siteTag(reader.organizationId));

  const [company, person] = await Promise.all([
    prisma.organization.findUniqueOrThrow({
      select: { brandSite: { select: { color: true, languages: true } }, logo: true, name: true },
      where: { id: reader.organizationId },
    }),
    prisma.user.findUniqueOrThrow({
      select: { email: true, image: true, name: true },
      where: { id: reader.userId },
    }),
  ]);

  return {
    company: {
      color: company.brandSite?.color ?? null,
      id: reader.organizationId,
      languages: company.brandSite?.languages ?? [],
      logo: company.logo,
      name: company.name,
      slug: reader.slug,
    },
    person: { ...person, id: reader.userId, role: reader.role },
    status: "ready",
    subscribed: reader.subscribed,
  };
}
