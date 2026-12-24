"use client";

import { FileButton } from "@zoonk/ui/components/file-button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { PaperclipIcon } from "lucide-react";
import { useTransition } from "react";
import { attachInvoiceAction } from "./_actions/attach-invoice";

/** The invoice they can download, or a way to add it. */
export function InvoiceCell({
  fileName,
  href,
  paymentId,
}: {
  fileName: string | null;
  href: string;
  paymentId: string;
}) {
  const [sending, startSending] = useTransition();

  if (fileName) {
    return (
      <a className="hit-area relative hover:underline" href={href} title={fileName}>
        {fileName}
      </a>
    );
  }

  return (
    <FileButton
      accept="application/pdf,image/jpeg,image/png"
      className="text-muted-foreground -ms-2.5 md:mt-2.25"
      disabled={sending}
      onChange={(event) => {
        const [file] = event.target.files ?? [];

        if (!file) {
          return;
        }

        const form = new FormData();
        form.set("file", file);
        form.set("paymentId", paymentId);
        event.target.value = "";

        startSending(async () => {
          const { data } = await safeAsync(() => attachInvoiceAction(form));

          if (data?.error !== null) {
            showErrorToast(data?.error ?? "The invoice didn't arrive. Try again.");
          }
        });
      }}
      size="sm"
      variant="ghost"
    >
      <PaperclipIcon aria-hidden="true" />
      {sending ? "Sending…" : "Add"}
    </FileButton>
  );
}
