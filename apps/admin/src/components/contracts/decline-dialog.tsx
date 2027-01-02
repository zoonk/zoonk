"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { XIcon } from "lucide-react";
import { type DeclinedProduct, declineRequestAction } from "./_actions/decline-request";
import { WhyField } from "./why-field";

export function DeclineItem({ onPick }: { onPick: () => void }) {
  return (
    <DropdownMenuItem onClick={onPick}>
      <XIcon aria-hidden="true" />
      Close the request
    </DropdownMenuItem>
  );
}

export function DeclineDialog({
  name,
  product,
  requestId,
  ...dialog
}: Pick<React.ComponentProps<typeof AdminConfirmDialog>, "onOpenChange" | "open"> & {
  name: string;
  product: DeclinedProduct;
  requestId: string | null;
}) {
  return (
    <AdminConfirmDialog
      {...dialog}
      action={declineRequestAction}
      confirmLabel="Close it"
      description="It leaves the list. They can ask again."
      title={`Close ${name}’s request?`}
    >
      <input name="contractId" type="hidden" value={requestId ?? ""} />
      <input name="product" type="hidden" value={product} />
      <WhyField required={false} />
    </AdminConfirmDialog>
  );
}
