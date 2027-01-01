"use client";

import { ACADEMY_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { type BrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { useShareLink } from "@zoonk/learn/_utils/use-share-link";
import { LearnLink } from "@zoonk/learn/learn-link";
import { CopyButton } from "@zoonk/learner-web/components/copy-button";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { PrinterIcon, ShareIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function FreshHome({
  company: { address, color, logo, name },
  hasPoster,
}: {
  company: Pick<BrandDashboard["company"], "address" | "color" | "logo" | "name">;
  /** It has a lesson to print the code of. */
  hasPoster: boolean;
}) {
  const t = useExtracted();
  const share = useShareLink();
  const url = `https://${address}`;

  return (
    <section className="bg-muted flex max-w-5xl flex-col items-start gap-6 rounded-2xl p-5 sm:flex-row sm:items-center sm:gap-10 lg:p-8">
      <a
        className="bg-background focus-visible:ring-ring/50 press flex w-full shrink-0 items-center gap-4 rounded-xl p-4 shadow-md outline-none [--press-scale:0.99] focus-visible:ring-[3px] sm:w-80"
        href={ACADEMY_PATH}
        rel="noreferrer"
        target="_blank"
      >
        <CompanyMark className="size-12" color={color} logo={logo} name={name} />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="font-semibold tracking-tight wrap-anywhere">{name}</span>
          <span className="text-muted-foreground truncate text-sm">{address}</span>
        </span>
      </a>
      <div className="flex min-w-0 flex-col items-start gap-5">
        <h2 className="text-2xl font-semibold tracking-tight text-balance">
          {t({
            description:
              "Over the button that shares a company's page, which nobody has opened yet.",
            message: "Send it to your customers",
          })}
        </h2>
        <div className="flex items-center gap-1">
          {/* oxlint-disable-next-line zoonk/main-action-in-bar -- One card of the dashboard's home. */}
          <Button onClick={() => void share({ title: name, url })} size="lg">
            <ShareIcon aria-hidden="true" data-icon="inline-start" />
            {t("Share")}
          </Button>
          <CopyButton label={t("address")} value={url} />
          {hasPoster && (
            <LearnLink
              aria-label={t({
                description:
                  "Names the button that opens a poster with a QR code, for a shop's counter or wall.",
                message: "Print a poster",
              })}
              className={buttonVariants({ size: "icon-lg", variant: "ghost" })}
              href="/setup/poster"
            >
              <PrinterIcon aria-hidden="true" className="text-muted-foreground" />
            </LearnLink>
          )}
        </div>
      </div>
    </section>
  );
}
