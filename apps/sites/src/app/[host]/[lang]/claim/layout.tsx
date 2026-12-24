import { ClaimRoom } from "@/components/claim-room";
import { SiteFrame } from "@/components/site-frame";
import { Suspense } from "react";

/** People come here from signing in too, so its title is there before anything about the page is read. */
export default function ClaimLayout({ children }: LayoutProps<"/[host]/[lang]/claim">) {
  return (
    <Suspense fallback={<ClaimRoom />}>
      <SiteFrame>{children}</SiteFrame>
    </Suspense>
  );
}
