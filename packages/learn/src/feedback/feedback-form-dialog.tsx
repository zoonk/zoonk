"use client";

import {
  Drawer,
  DrawerDescription,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { type FeedbackFormRequest } from "./feedback-contract";
import { FeedbackForm } from "./feedback-form";

function FeedbackFormHeader({
  isReport,
  title,
}: Partial<Pick<FeedbackFormRequest, "isReport" | "title">>) {
  const t = useExtracted("feedback");

  return (
    <DrawerHeader closeLabel={t("Close")}>
      <DrawerTitle>{title ?? (isReport ? t("Report a problem") : t("Send feedback"))}</DrawerTitle>
    </DrawerHeader>
  );
}

/** Kept past the close, which clears the request before focus goes back. */
function useLastOpener(request: FeedbackFormRequest | null): HTMLElement | undefined {
  const [opener, setOpener] = useState(request?.opener);

  if (request && request.opener !== opener) {
    setOpener(request.opener);
  }

  return opener;
}

export function FeedbackFormDialog({
  onClose,
  request,
}: {
  onClose: (request: FeedbackFormRequest) => void;
  request: FeedbackFormRequest | null;
}) {
  const t = useExtracted("feedback");
  const dialogRef = useRef<HTMLDivElement>(null);
  const opener = useLastOpener(request);

  return (
    <Drawer
      onOpenChange={(open) => {
        if (!open && request) {
          onClose(request);
        }
      }}
      open={request !== null}
    >
      <DrawerPopup
        finalFocus={opener && (() => (opener.isConnected ? opener : true))}
        initialFocus={request?.context.reportType === "saveFailure" ? dialogRef : undefined}
        ref={dialogRef}
      >
        <FeedbackFormHeader isReport={request?.isReport} title={request?.title} />

        {request && (
          <FeedbackForm
            context={request.context}
            layout="dialog"
            onSent={() => {
              showSuccessToast(t("Thanks! We got your message."));
              onClose(request);
            }}
          >
            {!request.isReport && (
              <DrawerDescription className="mb-4">
                {t("Ask a question, report a problem or share an idea. We answer by email.")}
              </DrawerDescription>
            )}
          </FeedbackForm>
        )}
      </DrawerPopup>
    </Drawer>
  );
}
