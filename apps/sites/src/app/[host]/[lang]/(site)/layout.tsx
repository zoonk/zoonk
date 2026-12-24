import { SiteFrame } from "@/components/site-frame";
import { RefreshStalePages } from "@zoonk/learner-web/lib/http/refresh-stale-pages";
import { Suspense } from "react";

export default function SiteLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  return (
    <>
      <Suspense>
        <SiteFrame>{children}</SiteFrame>
      </Suspense>
      <Suspense fallback={null}>
        <RefreshStalePages />
      </Suspense>
    </>
  );
}
