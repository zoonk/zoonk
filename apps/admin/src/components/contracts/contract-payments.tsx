import { type AdminTableColumn, AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { StateMark } from "@/components/state-mark";
import { formatCount, formatDay } from "@/lib/format";
import { type Contract } from "@zoonk/core/contracts/contract";
import { TableCell } from "@zoonk/ui/components/table";
import { daysBetweenIsoDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { formatMoney } from "./contract-words";
import { InvoiceCell } from "./invoice-cell";
import { PaidButton } from "./paid-button";

type Payment = Contract["payments"][number];

/** What's still being counted, which nobody can have paid. */
type SoFar = { cents: number; dueOn: Date; readyOn: Date };

const COLUMNS: AdminTableColumn[] = [
  { label: "Due" },
  { align: "right", label: "Amount", phone: "hide", size: "wide" },
  { label: "State", phone: "fact", size: "wide" },
  { label: "Invoice", phone: "hide" },
  { align: "right", label: "" },
];

function PaymentState({
  isNext,
  payment: { dueOn, isLate, paidOn },
  today,
}: {
  isNext: boolean;
  payment: Payment;
  today: string;
}) {
  if (paidOn) {
    return <StateMark state="completed">Paid {formatDay(paidOn)}</StateMark>;
  }

  if (isLate) {
    const days = daysBetweenIsoDays({ from: toIsoDay(dueOn), to: today });
    return <StateMark state="past_due">{formatCount(days, "day")} late</StateMark>;
  }

  return isNext ? <StateMark state="pending">Next</StateMark> : null;
}

/** A phone has no room for the amount's own column. */
function DueCell({ amount, dueOn }: { amount: string; dueOn: Date }) {
  return (
    <TableCell className="font-medium">
      {formatDay(dueOn)}
      <span className="text-muted-foreground block font-mono text-xs font-normal md:hidden">
        {amount}
      </span>
    </TableCell>
  );
}

function SoFarRow({ currency, soFar }: { currency: string; soFar: SoFar }) {
  const amount = `${formatMoney(soFar.cents, currency)} so far`;

  return (
    <AdminTableRow>
      <DueCell amount={amount} dueOn={soFar.dueOn} />
      <TableCell numeric>{amount}</TableCell>
      <TableCell>
        <StateMark state="pending">Ready {formatDay(soFar.readyOn)}</StateMark>
      </TableCell>
      <TableCell />
      <TableCell className="max-md:hidden" />
    </AdminTableRow>
  );
}

/**
 * Saying it's paid writes the day and who said so, and opens nothing. A price for everybody and the AI on top of it
 * are paid apart, so when both are here each says which it is.
 */
export function ContractPayments({
  currency,
  fileHref,
  payments,
  soFar,
  today,
}: {
  currency: string;
  fileHref: (paymentId: string) => string;
  payments: readonly Payment[];
  soFar: readonly SoFar[];
  today: string;
}) {
  const hasAgreed = payments.some(({ kind }) => kind === "agreed");
  const next = payments.find(({ isLate, mayBePaid }) => mayBePaid && !isLate);

  const rows = [
    ...payments.map((payment) => ({ dueOn: payment.dueOn, payment, soFar: null })),
    ...soFar.map((counted) => ({ dueOn: counted.dueOn, payment: null, soFar: counted })),
  ].toSorted((a, b) => Number(a.dueOn) - Number(b.dueOn));

  return (
    <AdminTableColumns columns={COLUMNS} emptyLabel="None." isEmpty={rows.length === 0}>
      {rows.map(({ payment, soFar: counted }) => {
        if (counted) {
          return (
            <SoFarRow
              currency={currency}
              key={`so far ${counted.dueOn.getTime()}`}
              soFar={counted}
            />
          );
        }

        const { amount, dueOn, fileName, id, kind, mayBePaid, paidOn } = payment;
        const ai = hasAgreed && kind === "used" ? " of AI" : "";
        const price = `${formatMoney(amount, currency)}${ai}`;

        return (
          <AdminTableRow key={id}>
            <DueCell amount={price} dueOn={dueOn} />
            <TableCell numeric>{price}</TableCell>
            <TableCell>
              <PaymentState
                isNext={next?.dueOn.getTime() === dueOn.getTime()}
                payment={payment}
                today={today}
              />
            </TableCell>
            <TableCell>
              {(fileName || paidOn || mayBePaid) && (
                <InvoiceCell fileName={fileName} href={fileHref(id)} paymentId={id} />
              )}
            </TableCell>
            <TableCell className="text-right max-md:col-span-full">
              {mayBePaid && <PaidButton due={formatDay(dueOn)} paymentId={id} today={today} />}
            </TableCell>
          </AdminTableRow>
        );
      })}
    </AdminTableColumns>
  );
}
