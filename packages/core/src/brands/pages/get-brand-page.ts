import "server-only";
import {
  type BrandExplorer,
  brandExplorerSchema,
} from "@zoonk/ai/tasks/brands/write-brand-explorer";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type BrandRole } from "../team/roles";

export type BrandPageWords = {
  example: string;
  /** The thing to play with; null when the page has none. */
  explorer: BrandExplorer | null;
  language: string;
  question: string;
};

export type EditableBrandPage = {
  company: { color: string | null; logo: string | null; name: string };
  /** The languages its words are ready in, the main one first. */
  languages: string[];
  page: BrandPageWords | null;
  role: BrandRole;
  subscribed: boolean;
};

/** A company's page as its team edits it, in one of its languages, or in its main one. */
export async function getBrandPage({
  language,
  organizationId,
}: { language?: string; organizationId?: string } = {}): Promise<
  BrandRefusal | (EditableBrandPage & { status: "ready" })
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  cacheTag(siteTag(reader.organizationId));

  const { brandPages, brandSite, logo, name } = await prisma.orm.public.Organization.where({
    id: reader.organizationId,
  })
    .select("logo", "name")
    .include("brandPages", (brandPagesRow) =>
      brandPagesRow.select("example", "explorer", "language", "question"),
    )
    .include("brandSite", (brandSiteRow) => brandSiteRow.select("color", "languages"))
    .firstOrThrow();

  const pages = (brandSite?.languages ?? []).flatMap(
    (offered) => brandPages.find((page) => page.language === offered) ?? [],
  );

  const page = pages.find((written) => written.language === language) ?? pages[0];
  const explorer = brandExplorerSchema.safeParse(page?.explorer);

  return {
    company: { color: brandSite?.color ?? null, logo, name },
    languages: pages.map((written) => written.language),
    page: page ? { ...page, explorer: explorer.data ?? null } : null,
    role: reader.role,
    status: "ready",
    subscribed: reader.subscribed,
  };
}
