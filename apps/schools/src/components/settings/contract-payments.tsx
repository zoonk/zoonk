import { type SchoolContract } from "@zoonk/core/schools/plans/see-contract";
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
import { formatPrice } from "@zoonk/utils/currency";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { CalendarDaysIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { FileRow } from "./file-row";

type Payment = NonNullable<SchoolContract["contract"]>["payments"][number];

async function PaymentRow({
  currency,
  isBesideFiles,
  payment: { amount, dueOn, hasInvoice, id, paidOn, state },
  schoolId,
}: {
  currency: string;
  /** Another row ends in its download, so this one keeps that room and the amounts line up. */
  isBesideFiles: boolean;
  payment: Payment;
  schoolId: string;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const toDate = (isoDate: string) =>
    formatIsoDate({ isoDate, locale, today: isoDate, year: "always" });

  const states = {
    late: t({
      description: "A payment whose day passed and that hasn't come.",
      message: "Overdue",
    }),
    next: t("Next payment"),
    paid:
      paidOn &&
      (paidOn === dueOn
        ? t({ description: "A payment that came.", message: "Paid" })
        : t("Paid on {day}", { day: toDate(paidOn) })),
  };

  const words = (
    <>
      <ListRowTitle>{toDate(dueOn)}</ListRowTitle>
      <ListRowDescription className={state === "late" ? "text-warning-text" : undefined}>
        {states[state]}
      </ListRowDescription>
    </>
  );

  const price = amount === null ? undefined : formatPrice(amount, currency, locale);

  if (hasInvoice) {
    return (
      <FileRow
        icon={<CalendarDaysIcon aria-hidden="true" />}
        id={id}
        schoolId={schoolId}
        trailing={price}
      >
        {words}
      </FileRow>
    );
  }

  return (
    <ListRow>
      <ListRowIcon>
        <CalendarDaysIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>{words}</ListRowContent>
      <ListRowTrailing>{price}</ListRowTrailing>
      {isBesideFiles && <ListRowChevronSpace />}
    </ListRow>
  );
}

/** What's owed, the next one, and what was paid. A late one is said here once, and closes nothing. */
export function ContractPayments({
  currency,
  payments,
  schoolId,
}: {
  currency: string;
  payments: readonly Payment[];
  schoolId: string;
}) {
  return (
    <ListGroup>
      {payments.map((payment) => (
        <PaymentRow
          currency={currency}
          isBesideFiles={payments.some(({ hasInvoice }) => hasInvoice)}
          key={payment.id}
          payment={payment}
          schoolId={schoolId}
        />
      ))}
    </ListGroup>
  );
}
