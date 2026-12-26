"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { ROW_BUTTON_CLASS } from "@/lib/row-button-class";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useRouter } from "next/navigation";
import { recordPaymentAction } from "./_actions/record-payment";
import { LabeledField } from "./labeled-field";

/** The day the money came, today unless staff pick another. Taken back from the toast. */
export function PaidButton({
  due,
  paymentId,
  today,
}: {
  due: string;
  paymentId: string;
  today: string;
}) {
  const router = useRouter();

  async function takeBack() {
    const form = new FormData();
    form.set("paymentId", paymentId);
    const { data } = await safeAsync(() => recordPaymentAction(form));

    if (data?.error === null) {
      router.refresh();
      return;
    }

    showErrorToast("It's still marked as paid. Try again.");
  }

  return (
    <AdminConfirmDialog
      action={recordPaymentAction}
      confirmLabel="It's paid"
      description="It keeps the day and your name. Nothing opens or closes."
      onConfirmed={() =>
        showSuccessToast("Marked as paid", { label: "Undo", onClick: () => void takeBack() })
      }
      title={`Did the payment due ${due} come?`}
      trigger={
        <Button className={ROW_BUTTON_CLASS} size="sm" variant="outline">
          It’s paid
        </Button>
      }
    >
      <input name="paymentId" type="hidden" value={paymentId} />
      <LabeledField label="It came on">
        {(id) => (
          <Input defaultValue={today} id={id} max={today} name="paidOn" required type="date" />
        )}
      </LabeledField>
    </AdminConfirmDialog>
  );
}
