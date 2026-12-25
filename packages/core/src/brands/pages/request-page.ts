import "server-only";
import { randomBytes } from "node:crypto";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type BrandSite, type Organization, db, eq, foundRow, tables } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { companyNameTag, siteTag } from "../../cache/tags";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { countOnceToday } from "../_utils/daily-count";
import { checkName, companyAddress, isNameOfDomain, lockNames, reserveName } from "./address";
import { startPages } from "./start-pages";

const KEY_BYTES = 32;
/**
 * Pages people ask for in a day, about $40 of writing with their courses and pictures. Their own ceiling, so someone typing websites
 * all day never uses up what guests on zoonk.com learn with.
 */
const MAX_DAILY_PAGES = 125;
const MAX_BATCH = 50;
/** `again` finds the products and writes the courses of a page that is up already. */
export type PageJob = { again?: boolean; language: string; organizationId: string };
type Admission =
  | { status: "invalid" | "limited" }
  | { status: "accepted"; slug: string; previewKey: string | null; job: PageJob | null };

/** A judged site stays as judged; one we couldn't read, or whose writing broke, gets another try. */
function canReadAgain(site: BrandSite) {
  return site.state === "unreadable" && !site.siteKind && !site.removedAt;
}

function admitted(site: BrandSite, slug: string): Admission {
  if (site.removedAt || site.state === "refused" || site.state === "unreadable") {
    return { status: "invalid" };
  }

  return {
    job:
      site.state === "reading"
        ? { language: site.languages[0] ?? "en", organizationId: site.organizationId }
        : null,
    previewKey: site.claimedAt ? null : site.previewKey,
    slug,
    status: "accepted",
  };
}

async function requestPage({
  website,
  locale,
  prospect,
}: {
  website: string;
  locale: SupportedLocale;
  prospect: boolean;
}): Promise<Admission> {
  const address = companyAddress(website);

  if (!address) {
    return { status: "invalid" };
  }

  const { domain } = address;

  const result = await db.transaction(async (tx): Promise<Admission> => {
    await lockNames(tx);

    const existing = await tx.query.organizations.findFirst({
      where: { domain },
      with: { brandSite: true },
    });

    const now = new Date();
    const current = existing?.brandSite;
    const readAgain = current && canReadAgain(current);

    if (current && prospect && !current.prospectedAt) {
      foundRow(
        await tx
          .update(tables.brandSites)
          .set({ prospectedAt: now })
          .where(eq(tables.brandSites.id, current.id))
          .returning({ id: tables.brandSites.id }),
      );
    }

    if (current && !readAgain) {
      return admitted(current, existing.slug);
    }

    if (existing && existing.kind !== "brand") {
      return { status: "invalid" };
    }

    if (!prospect && !(await countOnceToday(tx, { key: "brand-pages", limit: MAX_DAILY_PAGES }))) {
      return { status: "limited" };
    }

    if (readAgain) {
      const site = foundRow(
        await tx
          .update(tables.brandSites)
          .set({ state: "reading" })
          .where(eq(tables.brandSites.id, current.id))
          .returning(),
      );

      return admitted(site, existing.slug);
    }

    const company: Organization =
      existing ??
      foundRow(
        await tx
          .insert(tables.organizations)
          .values({
            domain,
            name: domain,
            slug: await reserveName({ domain, tx }),
            website: address.website,
          })
          .returning(),
      );

    // A brand we wrote about before keeps its address only when its own website spells it.
    const keepsName =
      isNameOfDomain({ domain, slug: company.slug }) &&
      (await checkName({ domain, organizationId: company.id, slug: company.slug, tx })) ===
        "available";

    if (existing && !keepsName) {
      const slug = await reserveName({ domain, tx });

      foundRow(
        await tx
          .update(tables.organizations)
          .set({ slug })
          .where(eq(tables.organizations.id, company.id))
          .returning({ id: tables.organizations.id }),
      );

      company.slug = slug;
    }

    const site = foundRow(
      await tx
        .insert(tables.brandSites)
        .values({
          languages: [locale],
          organizationId: company.id,
          previewKey: randomBytes(KEY_BYTES).toString("base64url"),
          prospectedAt: prospect ? now : null,
        })
        .returning(),
    );

    return admitted(site, company.slug);
  });

  if (result.status === "limited") {
    reportFailure("Company pages reached the day's ceiling, so new ones wait");
  }

  if (result.status === "accepted" && result.job) {
    revalidateCourseContent([companyNameTag(result.slug), siteTag(result.job.organizationId)]);
  }

  return result;
}

export function requestBrandPage(input: { website: string; locale: SupportedLocale }) {
  return requestPage({ ...input, prospect: false });
}

export async function requestProspectPages({
  approval,
  websites,
  locale,
}: {
  approval?: PasskeyAssertion;
  websites: string[];
  locale: SupportedLocale;
}) {
  if (websites.length === 0 || websites.length > MAX_BATCH) {
    return { status: "invalid" as const };
  }

  const gate = await approveStaffWrite({
    approval,
    write: { kind: "makeBrandPages", locale, websites: JSON.stringify(websites) },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const pages = await Promise.all(
    websites.map(async (website) => ({
      ...(await requestPage({ locale, prospect: true, website })),
      website,
    })),
  );

  await startPages(
    pages.flatMap((page) => (page.status === "accepted" && page.job ? [page.job] : [])),
  );

  return { pages, status: "accepted" as const };
}
