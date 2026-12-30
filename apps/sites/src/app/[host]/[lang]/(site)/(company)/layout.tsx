import { FirstShape } from "@/components/first-shape";
import { SitePageFrame } from "@/components/site-page";
import { UnclaimedState } from "@/components/unclaimed-state";
import { getCompanySite, hasAcademy } from "@/lib/site";
import { Suspense } from "react";

async function CompanyFrame({ children }: { children: React.ReactNode }) {
  const site = await getCompanySite();

  return hasAcademy(site) ? (
    <SitePageFrame site={site}>{children}</SitePageFrame>
  ) : (
    <UnclaimedState site={site} />
  );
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
