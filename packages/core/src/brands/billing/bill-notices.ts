import "server-only";
import { type BrandBillNoticeKind, db, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { toCents, toMonthCents } from "./_utils/bill-amounts";
import { readBillTerms } from "./_utils/bill-terms";
import { PAYMENT_GRACE_DAYS } from "./_utils/company-plan";

/** Our own ceiling is only for companies of Teams, which hear about it their own way. */
type NoticeKind = Exclude<BrandBillNoticeKind, "ceilingNear" | "ceilingReached">;

export type OwedBillNotice = {
  billingUrl: string;
  company: string;
  kind: NoticeKind;
  limitCents: number | null;
  /** The company's main language, which its owners read. */
  locale: string;
  owners: string[];
  /** When a failed payment stops the company paying for new lessons. */
  sponsorEndsAt: string;
  totalCents: number;
};

/**
 * Takes every notice the owners of a public page haven't been emailed, so each is sent once however many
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
        period: {
          closedAt: { isNull: true },
          organization: { kind: { ne: "teams" } },
          organizationId,
        },
        sentAt: { isNull: true },
      }),
    )
    .returning();

  if (claimed.length === 0) {
    return [];
  }

  const [company, periods, { fixedMicros, limitMicros }] = await Promise.all([
    db.query.organizations
      .findFirst({
        columns: { name: true, slug: true },
        where: { id: organizationId },
        with: {
          brandSite: { columns: { languages: true } },
          members: {
            columns: {},
            where: { role: "owner" },
            with: { user: { columns: { email: true } } },
          },
        },
      })
      .then(foundRow),
    db.query.brandPeriods.findMany({ where: { id: { in: claimed.map((row) => row.periodId) } } }),
    readBillTerms(db, organizationId),
  ]);

  return claimed.flatMap(({ kind, periodId }) => {
    const period = periods.find(({ id }) => id === periodId);

    return period && kind !== "ceilingNear" && kind !== "ceilingReached"
      ? [
          {
            billingUrl: siteUrl({ path: DASHBOARD_PATHS.billing, slug: company.slug }),
            company: company.name,
            kind,
            limitCents: limitMicros === null ? null : toCents(limitMicros),
            locale: company.brandSite?.languages[0] ?? DEFAULT_LOCALE,
            owners: company.members.map(({ user }) => user.email),
            periodId,
            sponsorEndsAt: new Date(
              period.startsAt.getTime() + PAYMENT_GRACE_DAYS * MS_PER_DAY,
            ).toISOString(),
            totalCents: toCents(fixedMicros) + toMonthCents(period.settledMicros, period),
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
