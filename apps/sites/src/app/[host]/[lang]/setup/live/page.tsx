import { GoLive } from "@/components/setup/go-live";
import { getTeamSite } from "@/lib/site";
import { suggestSiteAddress } from "@zoonk/core/brands/pages/site-address";
import { SETUP_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { Suspense } from "react";

/** Only an owner shows the academy to everyone, and only once it's written. */
async function Live() {
  const [site, address] = await Promise.all([getTeamSite(), suggestSiteAddress()]);

  if (site?.state !== "draft" || !address) {
    return redirect({ href: SETUP_PATH, locale: await getAppLocale() });
  }

  return <GoLive address={address} />;
}

export default function GoLivePage() {
  return (
    <Suspense fallback={null}>
      <Live />
    </Suspense>
  );
}
