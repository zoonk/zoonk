import { type SchoolBill } from "@zoonk/core/schools/billing/bill-ask";
import { type SchoolPlanName } from "@zoonk/core/schools/plans/school-plan";
import {
  ListGroup,
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { formatPrice } from "@zoonk/utils/currency";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { BookOpenIcon, CalendarDaysIcon, CircleAlertIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { AddLessons } from "./add-lessons";
import { BillToPay } from "./bill-to-pay";
import { CardRow } from "./card-row";
import { getLeftOut, getPlanName } from "./plan-words";

type Running = NonNullable<SchoolBill["running"]>;

/** How this page writes an amount, a day and a count of this bill. */
async function getWriters(currency: string) {
  const locale = await getAppLocale();

  return {
    toCount: (count: number) => new Intl.NumberFormat(getFormattingLocale(locale)).format(count),
    toDay: (isoDate: string) => formatIsoDate({ isoDate, locale, today: isoDate, year: "always" }),
    toPrice: (amount: number) => formatPrice(amount, currency, locale),
  };
}

/** When it's paid again, and how much with the students there are today. */
async function NextInvoice({ running }: { running: Running }) {
  const { amount, currency, isTrial, lastDay, next, renewsOn, stops } = running;

  const [t, { toCount, toDay, toPrice }] = await Promise.all([
    getExtracted(),
    getWriters(currency),
  ]);

  return (
    <ListRow>
      <ListRowIcon>
        <CalendarDaysIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>
          {stops
            ? t({ description: "Beside the day a plan stops.", message: "Last day" })
            : t({ description: "Beside the day a plan is paid again.", message: "Next invoice" })}
        </ListRowTitle>
        {!stops && next.amount !== amount && (
          <ListRowDescription>
            {t({
              description:
                "Under the next invoice: its price, since the school has more or fewer students now.",
              message:
                "{count, plural, one {{price} for today’s {amount} student} other {{price} for today’s {amount} students}}",
              values: {
                amount: toCount(next.students),
                count: next.students,
                price: toPrice(next.amount),
              },
            })}
          </ListRowDescription>
        )}
        {!stops && isTrial && (
          <ListRowDescription>{t("Your trial goes until then.")}</ListRowDescription>
        )}
      </ListRowContent>
      <ListRowTrailing>{toDay(stops ? lastDay : renewsOn)}</ListRowTrailing>
      <ListRowChevronSpace />
    </ListRow>
  );
}

/** A plan that renews by itself: its year's price, what it's for, and the next time it's paid. */
export async function CardPlan({
  payUrl,
  plan,
  running,
  schoolId,
}: {
  /** The page of the oldest invoice nobody paid. */
  payUrl: string | null;
  plan: SchoolPlanName;
  running: Running;
  schoolId: string;
}) {
  const { amount, currency, email, isFailing, perStudent, students, upgrade } = running;

  const [t, { toCount, toPrice }, name, leftOut] = await Promise.all([
    getExtracted(),
    getWriters(currency),
    getPlanName(plan),
    getLeftOut(plan),
  ]);

  return (
    <>
      {isFailing && payUrl && (
        <BillToPay
          icon={<CircleAlertIcon aria-hidden="true" className="text-warning" />}
          url={payUrl}
        >
          {t("The payment didn’t go through. Pay it and nothing stops.")}
        </BillToPay>
      )}
      <div className="flex flex-col gap-1.5">
        <BigQuantity>{toPrice(amount)}</BigQuantity>
        <span className="text-muted-foreground text-sm">
          {t({
            description: "Under a price: it's for one year, for this many students.",
            message:
              "{count, plural, =0 {a year} one {a year, for {amount} student} other {a year, for {amount} students}}",
            values: { amount: toCount(students), count: students },
          })}
        </span>
      </div>
      <ListGroup>
        <ListRow>
          <ListRowIcon>
            <BookOpenIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{name}</ListRowTitle>
            {leftOut && <ListRowDescription>{leftOut}</ListRowDescription>}
          </ListRowContent>
          <ListRowTrailing>
            {perStudent === null
              ? t({ description: "The least a school pays in a year.", message: "Smallest bill" })
              : t({
                  description: "What a year of the plan costs for one student.",
                  message: "{price} a student",
                  values: { price: toPrice(perStudent) },
                })}
          </ListRowTrailing>
          <ListRowChevronSpace />
        </ListRow>
        <NextInvoice running={running} />
        <CardRow email={email} schoolId={schoolId} />
      </ListGroup>
      {upgrade && (
        <AddLessons
          dueNow={upgrade.dueNow > 0 ? toPrice(upgrade.dueNow) : null}
          schoolId={schoolId}
          yearly={toPrice(upgrade.yearly)}
        />
      )}
    </>
  );
}
