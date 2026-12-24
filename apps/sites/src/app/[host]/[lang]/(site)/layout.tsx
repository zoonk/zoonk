import { FirstShape } from "@/components/first-shape";
import { SiteFrame } from "@/components/site-frame";
import { RefreshStalePages } from "@zoonk/learner-web/lib/http/refresh-stale-pages";
import { Suspense } from "react";

/** One frame for the whole site, so going between its pages never draws the company again. */
export default function SiteLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  return (
    <>
      <Suspense
        fallback={
          // A route with an id isn't known when Next.js draws it, so its shape waits too.
          <Suspense fallback={null}>
            <FirstShape />
          </Suspense>
        }
      >
        <SiteFrame>{children}</SiteFrame>
      </Suspense>
      <Suspense fallback={null}>
        <RefreshStalePages />
      </Suspense>
    </>
  );
}
