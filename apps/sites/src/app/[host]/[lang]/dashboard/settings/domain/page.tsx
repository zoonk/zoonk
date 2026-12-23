import { AddressList, type OwnAddress } from "@/components/dashboard/settings/address-list";
import { ConnectDomain, PendingRecords } from "@/components/dashboard/settings/own-domain";
import { SettingsPage } from "@/components/dashboard/settings/settings-page";
import { getBrandDomain } from "@zoonk/core/brands/domains/actions";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { readyOrMissing } from "@zoonk/dashboard/page/dashboard-answer";
import { RowsSkeleton } from "@zoonk/dashboard/page/rows-skeleton";
import { SubscribeInvite } from "@zoonk/dashboard/page/subscribe-invite";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Domain = Awaited<ReturnType<typeof getBrandDomain>>;

function toOwnAddress(domain: Domain): OwnAddress | null {
  if (domain.status === "removing") {
    return { hostname: domain.hostname, id: domain.id, state: "removing" };
  }

  if (domain.status !== "ready") {
    return null;
  }

  const { failingSince, hostname, id, verifiedAt } = domain;
  const settled = failingSince ? ("failing" as const) : ("live" as const);
  return { hostname, id, state: verifiedAt ? settled : "waiting" };
}

async function Address() {
  const [domain, { company, subscribed }] = await Promise.all([
    getBrandDomain().then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  const own = toOwnAddress(domain);

  return (
    <>
      <AddressList address={`${company.slug}.zoonk.app`} own={own} />
      {domain.status === "ready" && own?.state !== "live" && (
        <PendingRecords
          domain={domain.managedAt}
          records={domain.records}
          recordsMissing={domain.recordsMissing}
        />
      )}
      {!own && (subscribed ? <ConnectDomain /> : <SubscribeInvite reason="domain" />)}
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
