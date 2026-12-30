import { FirstShape } from "@/components/first-shape";
import { SendOn } from "@/components/send-on";
import { SitePageFrame } from "@/components/site-page";
import { UnclaimedState } from "@/components/unclaimed-state";
import { opensPlan } from "@/lib/open-plan";
import { getCompanySite, hasAcademy } from "@/lib/site";
import { Suspense } from "react";

async function CompanyFrame({ children }: { children: React.ReactNode }) {
  const site = await getCompanySite();

  if (!hasAcademy(site)) {
    return <UnclaimedState site={site} />;
  }

  if (await opensPlan(site)) {
    return (
      <>
        <SendOn href="/today" />
        <FirstShape />
      </>
    );
  }

  return <SitePageFrame site={site}>{children}</SitePageFrame>;
}

/** The company's own pages, open to everyone. The bar stays as someone goes between them. */
export default function CompanyLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  return (
    <Suspense
      fallback={
        <Suspense fallback={null}>
          <FirstShape />
        </Suspense>
      }
    >
      <CompanyFrame>{children}</CompanyFrame>
    </Suspense>
  );
}
