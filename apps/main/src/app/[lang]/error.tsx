"use client";

import { reportError } from "@zoonk/core/analytics/sentry-browser";
import { PageErrorMessage } from "@zoonk/learner-web/components/errors/page-error-message";
import { getPageRetry } from "@zoonk/learner-web/components/errors/page-retry";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useEffect } from "react";

export default function PageError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useExtracted("shell");

  useEffect(() => {
    reportError(error);
  }, [error]);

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
