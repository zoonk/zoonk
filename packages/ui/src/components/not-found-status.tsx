import { notFound } from "next/navigation";
import { Suspense } from "react";

function Throw(): never {
  notFound();
}

/**
 * Answers 404 for a page that draws its own message. Only a static page can still set the HTTP
 * status. The boundary stays empty in noscript so React hydrates the message without retrying the
 * throw and replacing the page.
 */
export function NotFoundStatus() {
  return (
    <noscript>
      <Suspense fallback={null}>
        <Throw />
      </Suspense>
    </noscript>
  );
}
