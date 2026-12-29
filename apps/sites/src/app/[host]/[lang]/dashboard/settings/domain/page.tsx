import { CompanyDomain, ConnectDomain } from "@/components/dashboard/settings/own-domain";
import { PageAddress } from "@/components/dashboard/settings/page-address";
import { SettingsPage } from "@/components/dashboard/settings/settings-page";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandDomain } from "@zoonk/core/brands/domains/actions";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function Address() {
  const [{ domain }, { company, subscribed }] = await Promise.all([
    getBrandDomain().then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  return (
    <>
      <PageAddress slug={company.slug} />
      {domain && <CompanyDomain domain={domain} slug={company.slug} />}
      {!domain && (subscribed ? <ConnectDomain /> : <SubscribeInvite reason="domain" />)}
    </>
  );
}

export default async function AddressPage() {
  const t = await getExtracted();

  return (
    <SettingsPage title={t("Address")}>
      <Suspense fallback={<RowsSkeleton />}>
        <Address />
      </Suspense>
    </SettingsPage>
  );
}
