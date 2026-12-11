"use client";

import { getPageRetry } from "@/components/errors/page-retry";
import { reportError } from "@zoonk/core/analytics/sentry-browser";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { Suspense, lazy, useEffect } from "react";

const PAGE_TITLE = "Zoonk";

/** Every page ships this boundary, so its content, messages and styles load only when it's needed: Next preloads the styles a boundary imports on every page. */
const GlobalErrorContent = lazy(() => import("@/components/errors/global-error-content"));

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    reportError(error);
  }, [error]);

  return (
    <html lang={DEFAULT_LOCALE}>
      <head>
        <title>{PAGE_TITLE}</title>
      </head>
      <body className="bg-background text-foreground font-sans antialiased">
        <Suspense fallback={null}>
          <GlobalErrorContent onRetry={getPageRetry({ error, retry })} />
        </Suspense>
      </body>
    </html>
  );
}
