"use client";

import { MY_COMPANY_PATH } from "@/lib/company-paths";
import { useReportError } from "@zoonk/core/analytics/use-report-error";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PageErrorMessage } from "@zoonk/learner-web/components/errors/page-error-message";
import { getPageRetry } from "@zoonk/learner-web/components/errors/page-retry";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

// copied-on-purpose: Next reads an error page from the app's own routes, each with its own way home.
export default function PageError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useExtracted();

  useReportError(error);

  return (
    <PageErrorMessage
      homeLink={
        <LearnLink
          className={buttonVariants({ variant: "ghost" })}
          href={MY_COMPANY_PATH}
          prefetch={false}
        >
          {t({
            description: "Leads to the first page of somebody's own company, Home.",
            message: "Back to Home",
          })}
        </LearnLink>
      }
      onRetry={getPageRetry({ error, retry })}
    />
  );
}
