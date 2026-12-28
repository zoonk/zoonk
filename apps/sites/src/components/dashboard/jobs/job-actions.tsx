"use client";

import { publishEditAction } from "@/lib/dashboard/change-actions";
import { type CompanyJobDetail } from "@zoonk/core/brands/openings/get-company-job";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { useShareLink } from "@zoonk/learn/_utils/use-share-link";
import { Button } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { ExternalLinkIcon, Share2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { usePublish } from "../use-publish";

/** Closing takes a job off every list. The plans people started for it stay. */
export function JobActions({ address, job }: { address: string; job: CompanyJobDetail }) {
  const t = useExtracted();
  const share = useShareLink();
  const { publish, publishing } = usePublish();
  const url = `https://${address}/jobs/${job.slug}`;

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
      {job.isOpen && (
        <TaskHeaderMenu>
          <DropdownMenuItem onClick={() => void share({ title: job.title, url })}>
            <Share2Icon aria-hidden="true" />
            {t("Share")}
          </DropdownMenuItem>
          <DropdownMenuItem render={<a href={url} rel="noreferrer" target="_blank" />}>
            <ExternalLinkIcon aria-hidden="true" />
            {t("See on your page")}
          </DropdownMenuItem>
        </TaskHeaderMenu>
      )}
    </>
  );
}
