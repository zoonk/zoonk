import { getSetupPath } from "@/lib/setup-paths";
import { type SchoolContract } from "@zoonk/core/schools/plans/see-contract";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Surface } from "@zoonk/learn/_components/surface";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { buttonVariants } from "@zoonk/ui/components/button";
import { formatPrice } from "@zoonk/utils/currency";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { PlanButton } from "./plan-button";
import { getLeftOut, getPlanName } from "./plan-words";

type Offer = NonNullable<SchoolContract["offers"]>[number];

async function OfferCard({
  isFirst,
  offer: { amount, currency, perStudent, plan, students },
  schoolId,
}: {
  /** The one we'd pick, while no trial is offered over it. */
  isFirst: boolean;
  offer: Offer;
  schoolId: string;
}) {
  const [t, locale, name, leftOut] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getPlanName(plan),
    getLeftOut(plan),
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
                  message: "a student, a month",
                })}
          </span>
        </div>
        {leftOut && <p className="text-muted-foreground text-sm">{leftOut}</p>}
      </div>
      {students > 0 && (
        <PlanButton
          sent={{ plan, schoolId, what: "checkout" }}
          variant={isFirst ? "default" : "outline"}
        >
          {t({ description: "Opens the page to pay a plan by card.", message: "Pay by card" })}
        </PlanButton>
      )}
    </Surface>
  );
}

async function TrialCard({ schoolId }: { schoolId: string }) {
  const t = await getExtracted();

  return (
    <Surface className="flex flex-col gap-6 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-section">{t("Try everything for 60 days")}</h2>
        <p className="text-muted-foreground text-sm">
          {t({
            description:
              "Under the offer of a trial: nobody is asked for a card, and nothing is charged.",
            message: "Nothing to pay, and no card.",
          })}
        </p>
      </div>
      <PlanButton sent={{ schoolId, what: "trial" }}>
        {t({ description: "[start-trial] Starts a school's 60 days.", message: "Start today" })}
      </PlanButton>
    </Surface>
  );
}

/** What a school can pay for, each at its own month's price, and the trial while it never had one. */
export async function PlanOffers({
  firstChargeOn,
  offers,
  schoolId,
  state,
  until,
}: {
  /** The day a card pays first, during a trial. */
  firstChargeOn: SchoolContract["firstChargeOn"];
  offers: readonly Offer[];
  schoolId: string;
  state: SchoolContract["state"];
  /** The trial's last day. */
  until: string | null;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const students = offers[0]?.students ?? 0;

  const toDate = (isoDate: string) =>
    formatIsoDate({ isoDate, locale, today: isoDate, year: "always" });

  const canTry = state === "none";
  const most = offers.at(-1);

  return (
    <>
      {canTry && <TrialCard schoolId={schoolId} />}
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
            <OfferCard
              isFirst={offer === most && !canTry}
              key={offer.plan}
              offer={offer}
              schoolId={schoolId}
            />
          ))}
        </div>
        {students === 0 && (
          <LearnLink
            className={buttonVariants({ className: "self-start", variant: "outline" })}
            href={getSetupPath(schoolId, "people")}
          >
            {t("Add your students")}
          </LearnLink>
        )}
        {students > 0 && firstChargeOn && until && (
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
    </>
  );
}
