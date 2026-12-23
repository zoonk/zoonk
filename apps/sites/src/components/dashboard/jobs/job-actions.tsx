"use client";

import { type CompanyJobDetail } from "@zoonk/core/brands/openings/get-company-job";
import { publishEditAction } from "@zoonk/dashboard/changes/change-actions";
import { usePublish } from "@zoonk/dashboard/changes/use-publish";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

/** Closing takes a job off every list. The plans people started for it stay. */
export function JobActions({ job }: { job: CompanyJobDetail }) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();

  return (
    <>
      <Button
        busy={publishing}
        onClick={() =>
          publish({
            message: job.isOpen ? t("The job is closed") : t("The job is open again"),
            save: () =>
              publishEditAction({
                id: job.id,
                model: "BrandOpening",
                set: { status: job.isOpen ? "closed" : "open" },
                was: { status: job.isOpen ? "open" : "closed" },
              }),
          })
        }
        size="bar"
        variant="outline"
      >
        {job.isOpen ? t("Close job") : t("Open again")}
      </Button>
      <LearnLink
        className={buttonVariants({ size: "bar", variant: "outline" })}
        href={`/dashboard/jobs/${job.id}/edit`}
      >
        {t("Edit")}
      </LearnLink>
    </>
  );
}
