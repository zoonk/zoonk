"use client";

import { reportError } from "@zoonk/core/analytics/sentry-browser";
import { Button } from "@zoonk/ui/components/button";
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
    <main className="mx-auto flex min-h-[75dvh] w-full max-w-sm flex-col justify-center gap-5 p-5">
      <h1 className="text-title">{t("This page didn’t load")}</h1>
      <Button onClick={retry} size="lg">
        {t("Try again")}
      </Button>
    </main>
  );
}
