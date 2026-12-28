import "server-only";
import { db, foundRow } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type Academy, getAcademy } from "../academy/get-academy";
import { type BrandRole } from "../team/roles";

type BrandPageWords = {
  example: string;
  language: string;
  /** Under the page's name; null until it's written. */
  line: string | null;
};

export type EditableBrandPage = {
  /** The page's courses, in its order. */
  courses: Academy["courses"];
  company: { color: string | null; logo: string | null; name: string };
  /** The languages its words are ready in, the main one first. */
  languages: string[];
  /** Its pages on social networks, in the order shown. Null until somebody looked for them. */
  links: string[] | null;
  page: BrandPageWords | null;
  role: BrandRole;
  subscribed: boolean;
  /** What the page groups them by, whose names people see. */
  topics: Academy["topics"];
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

  const { brandPages, brandSite, links, logo, name } = foundRow(
    await db.query.organizations.findFirst({
      columns: { links: true, logo: true, name: true },
      where: { id: reader.organizationId },
      with: {
        brandPages: { columns: { example: true, language: true, line: true } },
        brandSite: { columns: { color: true, languages: true } },
      },
    }),
  );

  const pages = (brandSite?.languages ?? []).flatMap(
    (offered) => brandPages.find((page) => page.language === offered) ?? [],
  );

  const page = pages.find((written) => written.language === language) ?? pages[0];

  const academy =
    page && (await getAcademy({ language: page.language, organizationId: reader.organizationId }));

  return {
    company: { color: brandSite?.color ?? null, logo, name },
    courses: academy?.courses ?? [],
    languages: pages.map((written) => written.language),
    links,
    page: page ?? null,
    role: reader.role,
    status: "ready",
    subscribed: reader.subscribed,
    topics: academy?.topics ?? [],
  };
}
