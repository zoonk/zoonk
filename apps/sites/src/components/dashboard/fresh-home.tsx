"use client";

import { ACADEMY_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { useShareLink } from "@zoonk/learn/_utils/use-share-link";
import { LearnLink } from "@zoonk/learn/learn-link";
import { CoursePicture } from "@zoonk/learner-web/company/course-card";
import { CopyButton } from "@zoonk/learner-web/components/copy-button";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { PrinterIcon, ShareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type HomePictureCourse } from "./home-card-pictures";

/** Before anyone comes: the academy as people get it from the company, and the way to send it. */
export function FreshHome({
  address,
  color,
  course,
  title,
}: {
  address: string;
  color: string | null;
  /** The first one on the academy; the title stands for it while there's none. */
  course?: HomePictureCourse;
  title: string;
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
        <CoursePicture
          className="aspect-3/2 w-full rounded-none"
          color={color}
          imageUrl={course?.imageUrl ?? null}
        />
        <span className="flex flex-col gap-1 p-4">
          <span className="font-semibold tracking-tight text-balance wrap-anywhere">
            {course?.title ?? title}
          </span>
          <span className="text-muted-foreground truncate text-sm">{address}</span>
        </span>
      </a>
      <div className="flex min-w-0 flex-col items-start gap-5">
        <h2 className="text-2xl font-semibold tracking-tight text-balance">
          {t({
            description:
              "Over the button that shares a company's academy, which nobody has opened yet.",
            message: "Send it to your customers",
          })}
        </h2>
        <div className="flex items-center gap-1">
          {/* oxlint-disable-next-line zoonk/main-action-in-bar -- One card of the dashboard's home. */}
          <Button onClick={() => void share({ title, url })} size="lg">
            <ShareIcon aria-hidden="true" data-icon="inline-start" />
            {t("Share")}
          </Button>
          <CopyButton label={t("address")} value={url} />
          {course && (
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
