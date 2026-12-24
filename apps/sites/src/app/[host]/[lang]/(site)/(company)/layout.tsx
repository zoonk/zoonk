import { SitePageFrame } from "@/components/site-page";
import { getCompanySite } from "@/lib/site";
import { Suspense } from "react";

async function CompanyFrame({ children }: { children: React.ReactNode }) {
  return <SitePageFrame site={await getCompanySite()}>{children}</SitePageFrame>;
}

/** The company's own pages, open to everyone. The header stays as someone goes between them. */
export default function CompanyLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  return (
    <Suspense>
      <CompanyFrame>{children}</CompanyFrame>
    </Suspense>
  );
}
