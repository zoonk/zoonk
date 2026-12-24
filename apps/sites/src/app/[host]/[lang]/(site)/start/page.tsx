import { CompanyHome } from "@/components/company-home";
import { HomeRoom } from "@/components/home-room";
import { getCompanySite, hasAcademy } from "@/lib/site";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { Suspense } from "react";

/** The home page itself, for someone whose plan here opens in its place. */
export const metadata: Metadata = { robots: { follow: true, index: false } };

async function Start() {
  const site = await getCompanySite();

  if (!hasAcademy(site)) {
    redirect({ href: "/", locale: await getAppLocale() });
  }

  return <CompanyHome site={site} />;
}

export default function StartPage() {
  return (
    <Suspense fallback={<HomeRoom />}>
      <Start />
    </Suspense>
  );
}
