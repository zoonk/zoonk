import { type CompanyJobs } from "@zoonk/core/brands/openings/list-company-jobs";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { BriefcaseIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { JobsPageForm } from "./jobs-page-form";

/** An admin gives the page that lists every job; anyone on the team can add them one at a time. */
export function NoJobs({ domain, role }: Pick<CompanyJobs, "domain" | "role">) {
  const t = useExtracted();
  const canReadPage = role !== "member" && domain !== null;

  return (
    <Empty className="flex-none">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <BriefcaseIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("Help people prepare for your jobs")}</h2>
        </EmptyTitle>
        {canReadPage && (
          <EmptyDescription>
            {t("Add the page that lists them. Each one shows up here.")}
          </EmptyDescription>
        )}
      </EmptyHeader>
      <EmptyContent className="w-full max-w-md items-stretch gap-6">
        {canReadPage && <JobsPageForm domain={domain} jobsPage={null} />}
        <LearnLink
          className={buttonVariants({
            className: "self-start",
            variant: canReadPage ? "outline" : "default",
          })}
          href="/dashboard/jobs/new"
        >
          {canReadPage ? t("Add one job yourself") : t("Add a job")}
        </LearnLink>
      </EmptyContent>
    </Empty>
  );
}
