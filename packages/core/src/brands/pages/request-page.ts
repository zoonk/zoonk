import "server-only";
import { randomBytes } from "node:crypto";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type BrandSite, type Organization, prisma } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { claimGuestSpend } from "../../entitlements/_utils/guest-spend-budget";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { siteHostTag } from "../sites/get-site";
import { checkName, companyAddress, lockNames, reserveName } from "./address";
import { startPages } from "./start-pages";

const KEY_BYTES = 32;
/** What making one page may cost, held before it starts. */
export const PAGE_MICROS = 20_000;
const MAX_BATCH = 50;
export type PageJob = { organizationId: string; language: string };
type Admission =
  | { status: "invalid" | "limited" }
  | { status: "accepted"; slug: string; previewKey: string | null; job: PageJob | null };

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

  const result = await prisma.$transaction<Admission>(async (tx) => {
    await lockNames(tx);

    const existing = await tx.organization.findUnique({
      include: { brandSite: true },
      where: { domain },
    });

    if (existing?.brandSite) {
      return admitted(existing.brandSite, existing.slug);
    }

    if (existing && existing.kind !== "brand") {
      return { status: "invalid" };
    }

    const now = new Date();

    if (!prospect && !(await claimGuestSpend({ costMicros: PAGE_MICROS, now, transaction: tx }))) {
      return { status: "limited" };
    }

    const company: Organization =
      existing ??
      (await tx.organization.create({
        data: {
          domain,
          name: domain,
          slug: await reserveName({ domain, tx }),
          website: address.website,
        },
      }));

    const slugAvailable = await checkName({ organizationId: company.id, slug: company.slug, tx });

    if (slugAvailable !== "available") {
      const slug = await reserveName({ domain, tx });
      await tx.organization.update({ data: { slug }, where: { id: company.id } });
      company.slug = slug;
    }

    const site = await tx.brandSite.create({
      data: {
        languages: [locale],
        organizationId: company.id,
        previewKey: randomBytes(KEY_BYTES).toString("base64url"),
        prospectedAt: prospect ? now : null,
      },
    });

    return admitted(site, company.slug);
  });

  if (result.status === "accepted" && result.job) {
    revalidateCourseContent([siteHostTag(`${result.slug}.zoonk.app`)]);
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
    websites.map((website) => requestPage({ locale, prospect: true, website })),
  );

  await startPages(
    pages.flatMap((page) => (page.status === "accepted" && page.job ? [page.job] : [])),
  );

  return { pages, status: "accepted" as const };
}
