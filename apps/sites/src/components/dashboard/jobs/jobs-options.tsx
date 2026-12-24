"use client";

import { stopPayingAction } from "@/lib/dashboard/job-actions";
import { requestProtectedAction } from "@/lib/dashboard/settings-actions";
import { useBrandPriceLines } from "@zoonk/company-prices/brand-price-lines";
import { type CompanyJobs } from "@zoonk/core/brands/openings/list-company-jobs";
import {
  ListGroup,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Spinner } from "@zoonk/ui/components/spinner";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic, useTransition } from "react";
import { useProtectedAction } from "../use-protected-action";
import { toShownAddress } from "./web-address";

function PageValue({ jobsPage }: { jobsPage: NonNullable<CompanyJobs["jobsPage"]> }) {
  const t = useExtracted();
  const { state, url } = jobsPage;

  return (
    <ListRowTrailing className="min-w-0 font-sans">
      <span className="truncate">{toShownAddress(url)}</span>
      {state === "reading" && (
        <Spinner
          aria-label={t({
            description: "[being-read] Our AI is reading the document or jobs page.",
            id: "beingRead",
            message: "Reading",
          })}
          className="size-3.5 shrink-0"
        />
      )}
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

/** Who pays when someone prepares for a job. It spends the company's money, so only an owner turns it on. */
function PayForApplicants({ isOwner, pays }: { isOwner: boolean; pays: boolean }) {
  const t = useExtracted();
  const { ask, pending } = useProtectedAction();
  const [stopping, startTransition] = useTransition();
  const [shown, show] = useOptimistic(pays);
  const { ai, lesson } = useBrandPriceLines(useAppLocale());
  const prices = { ai: ai.price, lesson: lesson.price };

  function getDescription() {
    if (shown) {
      return isOwner
        ? t({
            description:
              "Under the switch “Pay for applicants’ lessons” when it's on: what the company pays. {ai} is an estimate that says so, such as “About $0.60”.",
            message: "{lesson} for each finished lesson. {ai} for each new one.",
            values: prices,
          })
        : t({
            description:
              "The same line for someone who can turn the switch off but not on. {ai} is an estimate that says so, such as “About $0.60”.",
            message:
              "{lesson} for each finished lesson. {ai} for each new one. Only an owner can turn it back on.",
            values: prices,
          });
    }

    return isOwner
      ? t("Applicants need their own Zoonk subscription.")
      : t("Applicants need their own Zoonk subscription. An owner can change this.");
  }

  function stop() {
    startTransition(async () => {
      show(false);
      const { data } = await safeAsync(() => stopPayingAction());

      if (data?.status === "saved") {
        showSuccessToast(t("Applicants pay for themselves"));
      } else {
        showErrorToast(t("That didn’t work. Try again."));
      }
    });
  }

  return (
    <SwitchSettingRow
      checked={shown}
      description={getDescription()}
      disabled={pending || stopping || (!shown && !isOwner)}
      label={t("Pay for applicants’ lessons")}
      onCheckedChange={(next) => {
        if (next) {
          ask(() => requestProtectedAction({ input: {}, kind: "payForApplicants" }));
        } else {
          stop();
        }
      }}
    />
  );
}

/** Where the jobs come from and who pays to prepare for them, for admins and owners. */
export function JobsOptions({
  domain,
  isOwner,
  jobsPage,
  paysJobPrep,
}: Pick<CompanyJobs, "domain" | "jobsPage" | "paysJobPrep"> & { isOwner: boolean }) {
  const t = useExtracted();

  return (
    <ListGroup className="max-w-column">
      {domain && (
        <ListRowLink href="/dashboard/jobs/page">
          <ListRowContent>
            <ListRowTitle>{t("Your jobs page")}</ListRowTitle>
          </ListRowContent>
          {jobsPage && <PageValue jobsPage={jobsPage} />}
        </ListRowLink>
      )}
      <PayForApplicants isOwner={isOwner} pays={paysJobPrep} />
    </ListGroup>
  );
}
