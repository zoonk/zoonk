"use client";

import { saveJobsPageAction } from "@/lib/dashboard/job-actions";
import { type CompanyJobs } from "@zoonk/core/brands/openings/list-company-jobs";
import { ConfirmDialog } from "@zoonk/learner-web/components/confirm-dialog";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { JobsPageForm } from "./jobs-page-form";

function StopReading({ onStopped }: { onStopped: () => void }) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const label = t({
    description: "Stops reading a company's jobs from its own jobs page.",
    message: "Stop reading it",
  });

  function stop() {
    startTransition(async () => {
      const { data } = await safeAsync(() => saveJobsPageAction(null));

      if (data?.status === "saved") {
        onStopped();
      } else {
        showErrorToast(t("That didn’t go through. Try again."));
      }
    });
  }

  return (
    <>
      <Button
        aria-haspopup="dialog"
        className="self-start"
        onClick={() => setOpen(true)}
        variant="outline"
      >
        {label}
      </Button>
      <ConfirmDialog
        busy={pending}
        confirm={label}
        description={t("The jobs that came from it close. The ones you added stay.")}
        onConfirm={stop}
        onOpenChange={setOpen}
        open={open}
        title={t("Stop reading your jobs page?")}
        variant="destructive"
      />
    </>
  );
}

export function JobsPageSettings({
  domain,
  jobsPage,
}: {
  domain: string;
  jobsPage: CompanyJobs["jobsPage"];
}) {
  const router = useRouter();
  const leave = () => router.push("/dashboard/jobs");

  return (
    <>
      <JobsPageForm domain={domain} jobsPage={jobsPage} onSaved={leave} />
      {jobsPage && <StopReading onStopped={leave} />}
    </>
  );
}
