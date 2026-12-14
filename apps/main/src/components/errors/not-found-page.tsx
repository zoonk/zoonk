import { notFound } from "next/navigation";
import { Suspense } from "react";

function NotFoundStatus(): never {
  notFound();
}

/**
 * Only a static page can still set the HTTP status. Keep its empty status boundary in noscript
 * so React hydrates the message without retrying the throw and replacing the page.
 */
export function NotFoundPage({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}

      <noscript>
        <Suspense fallback={null}>
          <NotFoundStatus />
        </Suspense>
      </noscript>
    </>
  );
}
