"use client";

import { reportError } from "@zoonk/core/analytics/sentry-browser";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { useExtracted } from "next-intl";
import { useEffect } from "react";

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
    <StepScreen
      actions={
        <EnterButton className="grow lg:grow-0" onClick={retry}>
          {t("Try again")}
        </EnterButton>
      }
      title={t("This page didn’t load")}
    />
  );
}
