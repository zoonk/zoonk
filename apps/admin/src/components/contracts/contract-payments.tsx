import { type AdminTableColumn, AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { StateMark } from "@/components/state-mark";
import { formatCount, formatDay } from "@/lib/format";
import { type ShownContract } from "@zoonk/core/contracts/shown-contract";
import { TableCell } from "@zoonk/ui/components/table";
import { daysBetweenIsoDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { formatMoney } from "./contract-words";
import { InvoiceCell } from "./invoice-cell";
import { PaidButton } from "./paid-button";

type Payment = ShownContract["payments"][number];

const COLUMNS: AdminTableColumn[] = [
  { label: "Due" },
  { align: "right", label: "Amount", phone: "hide", size: "wide" },
  { fill: true, label: "State", phone: "fact" },
  { label: "Invoice", phone: "hide" },
  { align: "right", label: "" },
];

function PaymentState({
  isNext,
  payment: { amount, dueOn, paidOn },
  today,
}: {
  isNext: boolean;
  payment: Payment;
  today: string;
}) {
  if (paidOn) {
    return <StateMark state="completed">Paid {formatDay(paidOn)}</StateMark>;
  }

  if (amount === 0) {
    return null;
  }

  const late = daysBetweenIsoDays({ from: toIsoDay(dueOn), to: today });

  if (late > 0) {
    return <StateMark state="past_due">{formatCount(late, "day")} late</StateMark>;
  }

  return isNext ? <StateMark state="pending">Next</StateMark> : null;
}

/** What came in and what's owed. Saying it's paid writes the day and who said so, and opens nothing. */
export function ContractPayments({
  currency,
  fileHref,
  payments,
  today,
}: {
  currency: string;
  /** Where a payment's invoice is downloaded, by its id. */
  fileHref: (paymentId: string) => string;
  payments: readonly Payment[];
  today: string;
}) {
  const next = payments.find(
    ({ amount, dueOn, paidOn }) => !paidOn && amount !== 0 && toIsoDay(dueOn) >= today,
  );

  return (
    <AdminTableColumns columns={COLUMNS} emptyLabel="None." isEmpty={payments.length === 0}>
      {payments.map((payment) => {
        const { amount, dueOn, fileName, id, paidOn } = payment;
        const price = amount === null ? "—" : formatMoney(amount, currency);
        // Nothing can have come for an amount nobody knows yet, or for nothing.
        const canBePaid =
          !paidOn && Boolean(amount) && (id === next?.id || toIsoDay(dueOn) < today);

        return (
          <AdminTableRow key={id}>
            <TableCell className="font-medium">
              {formatDay(dueOn)}
              {/* A phone has no room for the amount's own column. */}
              <span className="text-muted-foreground block font-mono text-xs font-normal md:hidden">
                {price}
              </span>
            </TableCell>
            <TableCell numeric>{price}</TableCell>
            <TableCell>
              <PaymentState isNext={id === next?.id} payment={payment} today={today} />
            </TableCell>
            <TableCell>
              {(fileName || paidOn || canBePaid) && (
                <InvoiceCell fileName={fileName} href={fileHref(id)} paymentId={id} />
              )}
            </TableCell>
            <TableCell className="text-right max-md:col-span-full">
              {canBePaid && <PaidButton due={formatDay(dueOn)} paymentId={id} today={today} />}
            </TableCell>
          </AdminTableRow>
        );
      })}
    </AdminTableColumns>
  );
}
