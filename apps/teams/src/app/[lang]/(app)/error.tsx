"use client";

import { MY_COMPANY_PATH } from "@/lib/company-paths";
import { reportError } from "@zoonk/core/analytics/sentry-browser";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PageErrorMessage } from "@zoonk/learner-web/components/errors/page-error-message";
import { getPageRetry } from "@zoonk/learner-web/components/errors/page-retry";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useEffect } from "react";

/** For what fills the screen, such as a lesson, a practice or a way in. A page in the frame has its own. */
export default function PageError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useExtracted();

  useEffect(() => {
    reportError(error);
  }, [error]);

  return (
    <PageErrorMessage
      homeLink={
        <LearnLink
          className={buttonVariants({ variant: "ghost" })}
          href={MY_COMPANY_PATH}
          prefetch={false}
        >
          {t({ description: "Leads to somebody's own company.", message: "Go to Today" })}
        </LearnLink>
      }
      onRetry={getPageRetry({ error, retry })}
    />
  );
}
