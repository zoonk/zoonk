"use client";

import { useReportError } from "@zoonk/core/analytics/use-report-error";
import { PageErrorMessage } from "@zoonk/learner-web/components/errors/page-error-message";
import { getPageRetry } from "@zoonk/learner-web/components/errors/page-retry";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

export default function PageError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useExtracted("shell");

  useReportError(error);

  return (
    <PageErrorMessage
      homeLink={
        <Link className={buttonVariants({ variant: "ghost" })} href="/">
          {t("Go to the home page")}
        </Link>
      }
      onRetry={getPageRetry({ error, retry })}
    />
  );
}
