"use client";

import { TriangleAlertIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";

/** A charge that failed, what happens because of it and when. */
export function PaymentFailed({ sponsorEndsAt }: { sponsorEndsAt: string }) {
  const t = useExtracted();
  const format = useFormatter();
  const date = format.dateTime(new Date(sponsorEndsAt), { day: "numeric", month: "long" });

  return (
    <div className="flex flex-col gap-2" role="status">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <TriangleAlertIcon aria-hidden="true" className="text-warning-text size-5 shrink-0" />
        {t("Payment failed")}
      </h2>
      <p className="text-sm">
        {t("From {date}, new lessons use each learner’s own plan.", { date })}
      </p>
    </div>
  );
}
