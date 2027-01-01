import { TeamSiteProvider } from "@/lib/site-provider";
import { RefreshStalePages } from "@zoonk/learner-web/lib/http/refresh-stale-pages";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import "@/app/learner.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    robots: { follow: false, index: false },
    title: t({ description: "Opens the company's own public page.", message: "Your page" }),
  };
}

/** Outside the dashboard, whose pages are about a page people already open. */
export default function SetupLayout({ children }: LayoutProps<"/[host]/[lang]/setup">) {
  return (
    <TeamSiteProvider>
      {children}
      <Suspense fallback={null}>
        <RefreshStalePages everyPage />
      </Suspense>
    </TeamSiteProvider>
  );
}
