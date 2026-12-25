import "server-only";
import { type BrandBillNoticeKind, db, foundRow, matching, tables } from "@zoonk/db";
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
  const claimed = await db
    .update(tables.brandBillNotices)
    .set({ sentAt: new Date() })
    .where(
      matching.brandBillNotices({
        period: { closedAt: { isNull: true }, organizationId },
        sentAt: { isNull: true },
      }),
    )
    .returning();

  if (claimed.length === 0) {
    return [];
  }

  const [company, periods] = await Promise.all([
    db.query.organizations
      .findFirst({
        columns: { name: true, slug: true },
        where: { id: organizationId },
        with: {
          brandSite: { columns: { languages: true, monthlyLimitMicros: true } },
          members: {
            columns: {},
            where: { role: "owner" },
            with: { user: { columns: { email: true } } },
          },
        },
      })
      .then(foundRow),
    db.query.brandPeriods.findMany({ where: { id: { in: claimed.map((row) => row.periodId) } } }),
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
            locale: company.brandSite?.languages[0] ?? DEFAULT_LOCALE,
            owners: company.members.map(({ user }) => user.email),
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
  await db
    .update(tables.brandBillNotices)
    .set({ sentAt: null })
    .where(matching.brandBillNotices({ kind, periodId }));
}
