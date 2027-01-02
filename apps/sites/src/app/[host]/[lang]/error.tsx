"use client";

import { useReportError } from "@zoonk/core/analytics/use-report-error";
import { getPageRetry } from "@zoonk/learner-web/components/errors/page-retry";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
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
    <StepScreen
      actions={
        <EnterButton className="grow lg:grow-0" onClick={getPageRetry({ error, retry })}>
          {t("Try again")}
        </EnterButton>
      }
      title={t("This page didn’t load")}
    />
  );
}
