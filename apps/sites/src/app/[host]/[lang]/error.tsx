"use client";

import { useReportError } from "@zoonk/core/analytics/use-report-error";
import { getPageRetry } from "@zoonk/learner-web/components/errors/page-retry";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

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
    <main className="mx-auto flex min-h-[75dvh] w-full max-w-sm flex-col justify-center gap-5 p-5">
      <h1 className="text-title">{t("This page didn’t load")}</h1>
      <Button onClick={getPageRetry({ error, retry })} size="lg">
        {t("Try again")}
      </Button>
    </main>
  );
}
