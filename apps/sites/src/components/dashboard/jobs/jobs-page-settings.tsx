"use client";

import { saveJobsPageAction } from "@/lib/dashboard/job-actions";
import { type CompanyJobs } from "@zoonk/core/brands/openings/list-company-jobs";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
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
      <Button className="self-start" onClick={() => setOpen(true)} variant="outline">
        {label}
      </Button>
      <AlertDialog onOpenChange={setOpen} open={open}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Stop reading your jobs page?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("The jobs that came from it close. The ones you added stay.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction busy={pending} enter="off" onClick={stop} variant="destructive">
              {label}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
