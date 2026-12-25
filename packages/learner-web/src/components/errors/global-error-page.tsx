"use client";

import { reportError } from "@zoonk/core/analytics/sentry-browser";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { Suspense, useEffect } from "react";
import { getPageRetry } from "./page-retry";

export type GlobalErrorProps = { error: Error & { digest?: string }; retry: () => void };

/**
 * What an app's `global-error.tsx` draws, for an error no other boundary caught. Without that file
 * Next.js shows a page of its own, which reports nothing. Every page ships this, so `content` is
 * lazy: its words and styles load only when it's needed.
 */
export function GlobalErrorPage({
  content: Content,
  error,
  retry,
  title,
}: GlobalErrorProps & { content: React.ComponentType<{ onRetry: () => void }>; title?: string }) {
  useEffect(() => {
    reportError(error);
  }, [error]);

  return (
    <html lang={DEFAULT_LOCALE}>
      <body className="bg-background text-foreground font-sans antialiased">
        {title && <title>{title}</title>}
        <Suspense fallback={null}>
          <Content onRetry={getPageRetry({ error, retry })} />
        </Suspense>
      </body>
    </html>
  );
}
