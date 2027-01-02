"use client";

import { type BillMonth } from "@/lib/billing";
import { type BillPage } from "@zoonk/core/teams/money/change-plan";
import { buttonVariants } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useMoney } from "./use-money";

/** A month that's on two invoices has a page for each, told apart by its price. What a card refused is paid there. */
export function BillFiles({ month, pages }: { month: BillMonth; pages: readonly BillPage[] }) {
  const t = useExtracted();
  const money = useMoney(month.currency);

  return pages.map(({ amountCents, isDue, url }, index) => {
    const isToPay = month.isUnpaid && isDue && index === 0;

    return (
      <a
        className={buttonVariants({ size: "bar", variant: isToPay ? "default" : "outline" })}
        href={url}
        key={url}
        rel="noreferrer"
        target="_blank"
      >
        {!isToPay && <DownloadIcon aria-hidden="true" data-icon="inline-start" />}
        {isToPay
          ? t({
              description:
                "[pay-bill] A button on a company's bill whose card was refused. It opens Stripe's page.",
              id: "payBill",
              message: "Pay",
            })
          : t({
              description: "A button on a company's bill, which opens it as a page to download.",
              message: "Download",
            })}
        {pages.length > 1 && ` ${money(amountCents)}`}
        <span className="sr-only">{t("Opens in a new tab")}</span>
      </a>
    );
  });
}
