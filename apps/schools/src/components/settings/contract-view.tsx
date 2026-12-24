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
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { formatPrice } from "@zoonk/utils/currency";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { BookOpenIcon, FileTextIcon, UsersIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { ContractPayments } from "./contract-payments";
import { FileRow } from "./file-row";
import { getLeftOut, getPlanName } from "./plan-words";

function toDate(isoDate: string, locale: string): string {
  return formatIsoDate({ isoDate, locale, today: isoDate, year: "always" });
}

/** What was agreed to pay, or that it's a trial, over the day it goes until. */
async function Headline({
  contract,
  until,
}: {
  contract: NonNullable<SchoolContract["contract"]>;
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
              : t("until {day}", { day })}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <BigQuantity>{t("Trial")}</BigQuantity>
      {day && <span className="text-muted-foreground text-sm">{t("until {day}", { day })}</span>}
    </div>
  );
}

/** What happens now that the plan is over, with its days. Said here and nowhere else. */
async function Ended({ contract: { ends, state } }: { contract: SchoolContract }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  if (!ends) {
    return null;
  }

  const ended = toDate(ends.endedOn, locale);
  const works = toDate(ends.worksUntil, locale);
  const read = toDate(ends.readUntil, locale);

  return (
    <p className="text-reading">
      {state === "notice"
        ? t(
            "Your plan ended on {ended}. Everything works until {works}. After that you can only read, and take your records until {read}.",
            { ended, read, works },
          )
        : t(
            "Your plan ended on {ended}. Nothing can be changed now. You can read everything, and take your records until {read}.",
            { ended, read },
          )}
    </p>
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

  const [t, locale, name, leftOut] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getPlanName(plan),
    getLeftOut(plan),
  ]);

  const count = (value: number) => new Intl.NumberFormat(getFormattingLocale(locale)).format(value);

  return (
    <ListGroup>
      <ListRow>
        <ListRowIcon>
          <BookOpenIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{name}</ListRowTitle>
          {leftOut && <ListRowDescription>{leftOut}</ListRowDescription>}
          {!contract && !ends && until && (
            <ListRowDescription>
              {t("until {day}", { day: toDate(until, locale) })}
            </ListRowDescription>
          )}
        </ListRowContent>
        {(lentBy ?? contract?.schools) && (
          <ListRowTrailing>
            {lentBy ??
              t("{count, plural, one {# school} other {# schools}}", {
                count: contract?.schools ?? 0,
              })}
          </ListRowTrailing>
        )}
      </ListRow>
      {students !== null && (
        <ListRow>
          <ListRowIcon>
            <UsersIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Students")}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing>
            {contract
              ? t({
                  description: "How many students there are, of how many were agreed.",
                  message: "{now} of {agreed}",
                  values: { agreed: count(contract.people), now: count(students) },
                })
              : count(students)}
          </ListRowTrailing>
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

/** What was agreed, and nothing to buy. */
export async function ContractView({
  contract,
  schoolId,
}: {
  contract: SchoolContract;
  schoolId: string;
}) {
  const t = await getExtracted();
  const payments = contract.contract?.payments ?? [];
  const currency = contract.contract?.currency;

  return (
    <div className="flex flex-col gap-8">
      {contract.ends && <Ended contract={contract} />}
      {!contract.ends && contract.contract && (
        <Headline contract={contract.contract} until={contract.until} />
      )}
      <Terms contract={contract} schoolId={schoolId} />
      {currency && payments.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Payments")}</PageSectionTitle>
          <ContractPayments currency={currency} payments={payments} schoolId={schoolId} />
        </PageSection>
      )}
    </div>
  );
}

export function ContractViewSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-8">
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
