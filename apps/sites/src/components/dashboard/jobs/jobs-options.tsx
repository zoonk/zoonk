"use client";

import { publishChangeAction } from "@/lib/dashboard/change-actions";
import { type CompanyJobs } from "@zoonk/core/brands/openings/list-company-jobs";
import {
  ListGroup,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { Spinner } from "@zoonk/ui/components/spinner";
import { TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { usePublish } from "../use-publish";
import { toShownAddress } from "./web-address";

function PageValue({ jobsPage }: { jobsPage: NonNullable<CompanyJobs["jobsPage"]> }) {
  const t = useExtracted();
  const { state, url } = jobsPage;

  return (
    <ListRowTrailing className="min-w-0 font-sans">
      <span className="truncate">{toShownAddress(url)}</span>
      {state === "reading" && <Spinner aria-label={t("Reading")} className="size-3.5 shrink-0" />}
      {(state === "empty" || state === "unreadable") && (
        <TriangleAlertIcon
          aria-label={t("Couldn’t be read")}
          className="text-warning size-4 shrink-0"
          role="img"
        />
      )}
    </ListRowTrailing>
  );
}

/** Where the jobs come from and who pays to prepare for them, which an admin decides. */
export function JobsOptions({
  domain,
  jobsPage,
  paysJobPrep,
  siteId,
}: Pick<CompanyJobs, "domain" | "jobsPage" | "paysJobPrep" | "siteId">) {
  const t = useExtracted();
  const { publish } = usePublish();
  const [pays, show] = useOptimistic(paysJobPrep);

  return (
    <ListGroup>
      {domain && (
        <ListRowLink href="/dashboard/jobs/page">
          <ListRowContent>
            <ListRowTitle>{t("Your jobs page")}</ListRowTitle>
          </ListRowContent>
          {jobsPage && <PageValue jobsPage={jobsPage} />}
        </ListRowLink>
      )}
      <SwitchSettingRow
        checked={pays}
        description={
          pays
            ? t("You pay for AI usage and finished lessons.")
            : t("Applicants need their own Zoonk subscription.")
        }
        label={t("Pay for applicants")}
        onCheckedChange={(next) =>
          publish({
            message: next ? t("You pay for applicants") : t("Applicants pay"),
            onStart: () => show(next),
            save: () =>
              publishChangeAction({ id: siteId, model: "BrandSite", set: { paysJobPrep: next } }),
          })
        }
      />
    </ListGroup>
  );
}
