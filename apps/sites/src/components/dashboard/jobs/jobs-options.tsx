"use client";

import { stopPayingAction } from "@/lib/dashboard/job-actions";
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
import { PlanPrices } from "@zoonk/learner-web/brands/plan-prices";
import { Spinner } from "@zoonk/ui/components/spinner";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic, useState, useTransition } from "react";
import { ConfirmDialog } from "../confirm-dialog";
import { useBrandAction } from "../use-brand-action";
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

/** Who pays when someone prepares for a job. It spends the company's money, so only an owner turns it on, reading what it costs. */
function PayForApplicants({ isOwner, pays }: { isOwner: boolean; pays: boolean }) {
  const t = useExtracted();
  const { pending, run } = useBrandAction();
  const [asking, setAsking] = useState(false);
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
    <>
      <SwitchSettingRow
        checked={shown}
        description={getDescription()}
        disabled={pending || stopping || (!shown && !isOwner)}
        label={t("Pay for applicants’ lessons")}
        onCheckedChange={(next) => (next ? setAsking(true) : stop())}
      />
      <ConfirmDialog
        busy={pending}
        confirm={t({
          description: "Agrees that the company pays for its job applicants’ lessons.",
          message: "Pay for lessons",
        })}
        onConfirm={() =>
          run({ input: {}, kind: "payForApplicants" }, { onDone: () => setAsking(false) })
        }
        onOpenChange={setAsking}
        open={asking}
        title={t({
          description:
            "A company's owner agrees to pay for the lessons people take to get ready for its jobs.",
          message: "Pay for applicants’ lessons?",
        })}
      >
        <PlanPrices lines={["lesson", "ai"]} />
      </ConfirmDialog>
    </>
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
