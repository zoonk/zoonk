"use client";

import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { ACADEMY_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { type BrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { useShareLink } from "@zoonk/learn/_utils/use-share-link";
import { LearnLink } from "@zoonk/learn/learn-link";
import { CopyButton } from "@zoonk/learner-web/components/copy-button";
import { StillPicture } from "@zoonk/player/lesson/_components/still-picture";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { PrinterIcon, ShareIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const PICTURE_WIDTHS = { computer: 256, phone: "screen" } as const;

/** Before anyone comes: the page as people get it from the company, and the way to send it. */
export function FreshHome({
  company: { address, color, logo, name },
  lesson,
}: {
  company: Pick<BrandDashboard["company"], "address" | "color" | "logo" | "name">;
  /** The page's first; the company stands for it while there's none. */
  lesson?: CompanyCourse;
}) {
  const t = useExtracted();
  const share = useShareLink();
  const url = `https://${address}`;

  return (
    <section className="bg-muted flex max-w-5xl flex-col items-start gap-6 rounded-2xl p-5 sm:flex-row sm:items-center sm:gap-10 lg:p-8">
      <a
        className="bg-background focus-visible:ring-ring/50 press flex w-full shrink-0 flex-col overflow-hidden rounded-xl shadow-md outline-none [--press-scale:0.99] focus-visible:ring-[3px] sm:w-64"
        href={ACADEMY_PATH}
        rel="noreferrer"
        target="_blank"
      >
        {lesson?.cover ? (
          <StillPicture
            className="rounded-none border-0 border-b"
            isMain
            picture={lesson.cover}
            widths={PICTURE_WIDTHS}
          />
        ) : (
          <span className="flex aspect-3/2 items-center justify-center border-b">
            <CompanyMark className="size-16" color={color} logo={logo} name={name} />
          </span>
        )}
        <span className="flex flex-col gap-1 p-4">
          <span className="font-semibold tracking-tight text-balance wrap-anywhere">
            {lesson?.title ?? name}
          </span>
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
          {lesson && (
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
