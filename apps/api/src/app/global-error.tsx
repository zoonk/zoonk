"use client";

import { reportError } from "@zoonk/core/analytics/sentry-browser";
import NextError from "next/error";
import { useEffect } from "react";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    reportError(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        {/* The App Router doesn't expose error status codes, so 0 renders a generic message. */}
        <NextError statusCode={0} />
      </body>
    </html>
  );
}
