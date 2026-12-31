import { type SchoolBill } from "@zoonk/core/schools/billing/bill-ask";
import { type SchoolContract } from "@zoonk/core/schools/plans/see-contract";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Surface } from "@zoonk/learn/_components/surface";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { formatPrice } from "@zoonk/utils/currency";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { DownloadIcon, FileTextIcon, UsersIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { CardInvoices } from "./card-invoices";
import { CardPlan } from "./card-plan";
import { ContractPayments } from "./contract-payments";
import { FileRow } from "./file-row";
import { OtherPlanWords } from "./other-plan-words";
import { PlanOffers } from "./plan-offers";
import { PlanRow } from "./plan-row";
import { getPlanHas, getPlanName } from "./plan-words";
import { RenewSwitch } from "./renew-switch";

function toDate(isoDate: string, locale: string): string {
  return formatIsoDate({ isoDate, locale, today: isoDate, year: "always" });
}

/** What was agreed to pay, or the days a trial still has, over the day it goes until. */
async function Headline({
  contract,
  daysLeft,
  until,
}: {
  contract: NonNullable<SchoolContract["contract"]>;
  daysLeft: number | null;
  until: string | null;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const day = until && toDate(until, locale);
  const { amount, currency } = contract;

  if (amount !== null && currency) {
    return (
      <div className="flex flex-col gap-1.5">
        <BigQuantity>{formatPrice(amount, currency, locale)}</BigQuantity>
        {day && (
          <span className="text-muted-foreground text-sm">
            {contract.isYear
              ? t({
                  description:
                    "Under a price: it's for one year, and the last day of the contract.",
                  message: "a year, until {day}",
                  values: { day },
                })
              : t({
                  description: "[date] The last day of a contract, under its price.",
                  message: "until {day}",
                  values: { day },
                })}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <BigQuantity>
        {t("{count, plural, one {# day} other {# days}}", { count: daysLeft ?? 0 })}
      </BigQuantity>
      {day && (
        <span className="text-muted-foreground text-sm">
          {t({
            description: "Under how many days a school's trial still has, and its last day.",
            message: "left in your trial, until {day}",
            values: { day },
          })}
        </span>
      )}
    </div>
  );
}

/** When the plan agreed for later starts, and what works until then. */
async function NextPlan({ ends, nextOn, state }: SchoolContract & { nextOn: string }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const next = toDate(nextOn, locale);

  if (!ends) {
    return t("Your plan starts on {next}.", { next });
  }

  if (state === "readOnly") {
    return t("Your next plan starts on {next}. Until then you can only read.", { next });
  }

  return nextOn <= ends.worksUntil
    ? t("Your next plan starts on {next}. Everything works until then.", { next })
    : t(
        "Your next plan starts on {next}. Everything works until {works}. After that you can only read until it starts.",
        { next, works: toDate(ends.worksUntil, locale) },
      );
}

/** The days a plan that's over still has. */
async function LastDays({
  ends: { endedOn, readUntil, worksUntil },
  isTrial,
  state,
}: {
  ends: NonNullable<SchoolContract["ends"]>;
  isTrial: boolean;
  state: SchoolContract["state"];
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const ended = toDate(endedOn, locale);
  const read = toDate(readUntil, locale);

  if (isTrial) {
    return t(
      "Your trial ended on {ended}. Nothing is lost: pick a plan and it all goes on. Until {read} you can read and download everything.",
      { ended, read },
    );
  }

  return state === "notice"
    ? t(
        "Your plan ended on {ended}. Everything works until {works}. After that you can only read, and take your records until {read}.",
        { ended, read, works: toDate(worksUntil, locale) },
      )
    : t(
        "Your plan ended on {ended}. Nothing can be changed now. You can read everything, and take your records until {read}.",
        { ended, read },
      );
}

/** What happens while no plan runs. Said here and nowhere else. */
async function Between({ contract }: { contract: SchoolContract }) {
  const t = await getExtracted();
  const { ends, hadNoDays, isTrial, nextOn, state } = contract;

  // There's nothing in it yet to take out.
  if (hadNoDays && ends) {
    return (
      <p className="text-reading">
        {t("You already tried Zoonk. Pick a plan to start, or talk to us if you need more days.")}
      </p>
    );
  }

  return (
    <div className="flex flex-col items-start gap-5">
      <p className="text-reading">
        {nextOn ? (
          <NextPlan {...contract} nextOn={nextOn} />
        ) : (
          ends && <LastDays ends={ends} isTrial={isTrial} state={state} />
        )}
      </p>
      {ends && (
        <LearnLink className={buttonVariants({ variant: "outline" })} href="/settings/data">
          <DownloadIcon aria-hidden="true" data-icon="inline-start" />
          {t("Download everything")}
        </LearnLink>
      )}
    </div>
  );
}

async function Terms({
  contract: about,
  schoolId,
}: {
  contract: SchoolContract;
  schoolId: string;
}) {
  const { contract, ends, lentBy, plan, students, until } = about;

  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const count = (value: number) => new Intl.NumberFormat(getFormattingLocale(locale)).format(value);

  return (
    <ListGroup>
      <PlanRow
        detail={!contract && !ends && until && t("until {day}", { day: toDate(until, locale) })}
        plan={plan}
      >
        {(lentBy ?? contract?.schools) && (
          <ListRowTrailing>
            {lentBy ??
              t("{count, plural, one {# school} other {# schools}}", {
                count: contract?.schools ?? 0,
              })}
          </ListRowTrailing>
        )}
      </PlanRow>
      {students !== null && (
        <ListRow>
          <ListRowIcon>
            <UsersIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Students")}</ListRowTitle>
            {contract && contract.amount !== null && (
              <ListRowDescription>
                {t({
                  description:
                    "Under how many students a school has now: how many its contract was made for.",
                  message:
                    "{count, plural, one {Contract for {amount} student} other {Contract for {amount} students}}",
                  values: { amount: count(contract.people), count: contract.people },
                })}
              </ListRowDescription>
            )}
          </ListRowContent>
          <ListRowTrailing>{count(students)}</ListRowTrailing>
        </ListRow>
      )}
      {contract?.hasFile && (
        <FileRow icon={<FileTextIcon aria-hidden="true" />} id={contract.id} schoolId={schoolId}>
          <ListRowTitle>{t("Signed contract")}</ListRowTitle>
        </FileRow>
      )}
    </ListGroup>
  );
}

/** The plan now: the days a trial has, a price and what it's for, or that it's over. */
function PlanNow({ bill, contract: about, schoolId }: PlanProps) {
  const { contract, daysLeft, ends, nextOn, offers, plan, state, until } = about;

  if (bill?.running) {
    const payUrl = bill.invoices.findLast(({ status }) => status === "due")?.url ?? null;
    return <CardPlan payUrl={payUrl} running={bill.running} schoolId={schoolId} />;
  }

  // What it can pay for says the plans and the students itself.
  const hasTerms = plan && (!offers || contract?.hasFile);

  return (
    <>
      {(ends ?? (nextOn && state === "none")) && <Between contract={about} />}
      {!ends && contract && <Headline contract={contract} daysLeft={daysLeft} until={until} />}
      {hasTerms && <Terms contract={about} schoolId={schoolId} />}
    </>
  );
}

/** What the other plan adds, once, for whoever handles the plan. Our team changes a contract, from the page's top. */
async function OtherPlan({
  more: { amount, currency },
}: {
  more: NonNullable<SchoolContract["more"]>;
}) {
  const [locale, name, has] = await Promise.all([
    getAppLocale(),
    getPlanName("schoolAndLessons"),
    getPlanHas("schoolAndLessons"),
  ]);

  return (
    <Surface className="p-5">
      <OtherPlanWords has={has} monthly={formatPrice(amount, currency, locale)} name={name} />
    </Surface>
  );
}

type PlanProps = { bill: SchoolBill | null; contract: SchoolContract; schoolId: string };

/** What it has and what it pays, however it pays, and what it can pay for when nothing does. */
export async function ContractView({ bill, contract, schoolId }: PlanProps) {
  const t = await getExtracted();
  const payments = contract.contract?.payments ?? [];
  const currency = contract.contract?.currency;

  return (
    <div className="flex flex-col gap-9">
      <PlanNow bill={bill} contract={contract} schoolId={schoolId} />
      {contract.offers && !bill?.running && (
        <PlanOffers
          firstChargeOn={contract.firstChargeOn}
          offers={contract.offers}
          schoolId={schoolId}
          until={contract.until}
        />
      )}
      {currency && payments.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Payments")}</PageSectionTitle>
          <ContractPayments currency={currency} payments={payments} schoolId={schoolId} />
        </PageSection>
      )}
      {contract.more && (
        <details>
          <summary className="cursor-pointer py-3 font-medium">{t("Compare plans")}</summary>
          <OtherPlan more={contract.more} />
        </details>
      )}
      {bill && bill.invoices.length > 0 && (
        <details>
          <summary className="cursor-pointer py-3 font-medium">{t("Invoices")}</summary>
          <CardInvoices invoices={bill.invoices} />
        </details>
      )}
      {bill?.running && !contract.nextOn && (
        <RenewSwitch schoolId={schoolId} stops={bill.running.stops} until={bill.running.lastDay} />
      )}
    </div>
  );
}

export function ContractViewSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-9">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-10 w-56 rounded-md" />
        <Skeleton className="h-4 w-48 rounded-sm" />
      </div>
      <div className="flex flex-col gap-6">
        <Skeleton className="h-5 w-full rounded-sm" />
        <Skeleton className="h-5 w-full rounded-sm" />
      </div>
    </div>
  );
}
