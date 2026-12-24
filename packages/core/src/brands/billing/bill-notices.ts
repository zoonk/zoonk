import "server-only";
import { type BrandBillNoticeKind, and, listOf, prisma, related } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { toCents } from "./_utils/bill-amounts";
import { PAYMENT_GRACE_DAYS, SUBSCRIPTION_CENTS } from "./_utils/company-plan";

export type OwedBillNotice = {
  billingUrl: string;
  company: string;
  kind: BrandBillNoticeKind;
  limitCents: number | null;
  /** The company's main language, which its owners read. */
  locale: string;
  owners: string[];
  /** When a failed payment stops the company paying for new lessons. */
  sponsorEndsAt: string;
  totalCents: number;
};

/**
 * Takes every notice a company's owners haven't been emailed, so each is sent once however many
 * runs look. A send nobody received puts its notice back with `returnBillNotice`.
 */
export async function claimBillNotices(
  organizationId: string,
): Promise<(OwedBillNotice & { periodId: string })[]> {
  const claimed = await prisma.orm.public.BrandBillNotice.where((row) =>
    and(
      row.period.some((period) =>
        and(period.closedAt.isNull(), period.organizationId.eq(organizationId)),
      ),
      row.sentAt.isNull(),
    ),
  ).updateAll({ sentAt: new Date() });

  if (claimed.length === 0) {
    return [];
  }

  const [company, periods] = await Promise.all([
    prisma.orm.public.Organization.where({ id: organizationId })
      .select("name", "slug")
      .include("brandSite", (brandSite) => brandSite.select("languages", "monthlyLimitMicros"))
      .include("members", (members) =>
        members
          .where({ role: "owner" })
          .select("id")
          .include("user", (userRows) => userRows.select("email")),
      )
      .firstOrThrow(),
    prisma.orm.public.BrandPeriod.where((row) =>
      row.id.in(claimed.map((brandPeriod) => brandPeriod.periodId)),
    ).all(),
  ]);

  const limit = company.brandSite?.monthlyLimitMicros ?? null;

  return claimed.flatMap(({ kind, periodId }) => {
    const period = periods.find(({ id }) => id === periodId);

    return period
      ? [
          {
            billingUrl: siteUrl({ path: DASHBOARD_PATHS.billing, slug: company.slug }),
            company: company.name,
            kind,
            limitCents: limit === null ? null : toCents(limit),
            locale: listOf(company.brandSite?.languages ?? null)[0] ?? DEFAULT_LOCALE,
            owners: company.members.map(({ user }) => related(user).email),
            periodId,
            sponsorEndsAt: new Date(
              period.startsAt.getTime() + PAYMENT_GRACE_DAYS * MS_PER_DAY,
            ).toISOString(),
            totalCents: SUBSCRIPTION_CENTS + toCents(period.settledMicros),
          },
        ]
      : [];
  });
}

export async function returnBillNotice({
  kind,
  periodId,
}: Pick<OwedBillNotice, "kind"> & { periodId: string }): Promise<void> {
  await prisma.orm.public.BrandBillNotice.where({ kind, periodId }).updateAndCount({
    sentAt: null,
  });
}
