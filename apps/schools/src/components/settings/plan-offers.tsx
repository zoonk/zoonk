import { type SchoolContract } from "@zoonk/core/schools/plans/see-contract";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Surface } from "@zoonk/learn/_components/surface";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { formatPrice } from "@zoonk/utils/currency";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { PlanButton } from "./plan-button";
import { getPlanHas, getPlanName } from "./plan-words";

type Offer = NonNullable<SchoolContract["offers"]>[number];

async function OfferCard({
  isFirst,
  offer: { amount, currency, perStudent, plan, students },
  schoolId,
}: {
  /** The one we'd pick. */
  isFirst: boolean;
  offer: Offer;
  schoolId: string;
}) {
  const [t, locale, name, has] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getPlanName(plan),
    getPlanHas(plan),
  ]);

  return (
    <Surface className="flex flex-col gap-5 p-5">
      <div className="flex flex-1 flex-col gap-3">
        <h3 className="text-sm font-medium">{name}</h3>
        <div className="flex flex-col gap-1">
          <BigQuantity className="text-3xl">
            {formatPrice(students > 0 ? amount : perStudent, currency, locale)}
          </BigQuantity>
          <span className="text-muted-foreground text-sm">
            {students > 0
              ? t({
                  description:
                    "Under a month's price for the whole school: what one student costs.",
                  message: "a month, {price} a student",
                  values: { price: formatPrice(perStudent, currency, locale) },
                })
              : t({
                  description: "Beside a price: what it pays for, one student for one month.",
                  message: "per student, per month",
                })}
          </span>
        </div>
        <p className="text-muted-foreground text-sm">{has}</p>
      </div>
      <PlanButton
        sent={{ plan, schoolId, what: "checkout" }}
        variant={isFirst ? "default" : "outline"}
      >
        {t({ description: "Opens the page to pay a plan by card.", message: "Pay by card" })}
      </PlanButton>
    </Surface>
  );
}

/** What a school can pay for, each at its own month's price. */
export async function PlanOffers({
  firstChargeOn,
  offers,
  schoolId,
  until,
}: {
  /** The day a card pays first, during a trial. */
  firstChargeOn: SchoolContract["firstChargeOn"];
  offers: readonly Offer[];
  schoolId: string;
  /** The trial's last day. */
  until: string | null;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const students = offers[0]?.students ?? 0;

  const toDate = (isoDate: string) =>
    formatIsoDate({ isoDate, locale, today: isoDate, year: "always" });

  const most = offers.at(-1);

  return (
    <PageSection>
      <PageSectionTitle>
        {students > 0
          ? t({
              description: "Over the two plans' prices, worked out for this school.",
              message:
                "{count, plural, one {For your {amount} student} other {For your {amount} students}}",
              values: {
                amount: new Intl.NumberFormat(getFormattingLocale(locale)).format(students),
                count: students,
              },
            })
          : t({ description: "Over the two plans a school can pay for.", message: "Plans" })}
      </PageSectionTitle>
      <div className="grid gap-4 sm:grid-cols-2">
        {offers.toReversed().map((offer) => (
          <OfferCard isFirst={offer === most} key={offer.plan} offer={offer} schoolId={schoolId} />
        ))}
      </div>
      {firstChargeOn && until && (
        <p className="text-muted-foreground text-sm">
          {firstChargeOn > until
            ? t({
                description:
                  "Under the prices, during a trial: paying now still leaves the trial whole.",
                message: "Your trial goes on. The first payment is on {day}.",
                values: { day: toDate(firstChargeOn) },
              })
            : t({
                description:
                  "Under the prices, in the last two days of a trial: a plan bought now is paid at once.",
                message: "Your trial ends on {day}, so you pay today.",
                values: { day: toDate(until) },
              })}
        </p>
      )}
    </PageSection>
  );
}
