"use client";

import { useReportError } from "@zoonk/core/analytics/use-report-error";
import NextError from "next/error";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useReportError(error);

  return (
    <html lang="en">
      <body>
        {/* The App Router doesn't expose error status codes, so 0 renders a generic message. */}
        <NextError statusCode={0} />
      </body>
    </html>
  );
}
