import { getActiveSubscription } from "@zoonk/core/auth/subscription";
import { getOwnDomain } from "@zoonk/core/people/addresses/own-domain";
import {
  getPersonAddress,
  getPersonSiteAddress,
} from "@zoonk/core/people/addresses/person-addresses";
import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { getOwnPage } from "@zoonk/core/people/profile/get-own-page";
import { Page, PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { SubscribeGate } from "@zoonk/learn/_components/subscribe-gate";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { AuthGatePage } from "@zoonk/learner-web/components/auth-gate";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { GlobeIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { OwnAddresses } from "./own-domain-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your address") };
}

async function Address({ username }: Pick<OwnPage, "username">) {
  const [t, own, subscription] = await Promise.all([
    getExtracted(),
    getOwnDomain(),
    getActiveSubscription(),
  ]);

  const domain = own.status === "ready" ? own.domain : null;
  // Under their own domain, the two they keep whatever happens to it.
  const site = username ? getPersonSiteAddress(username)?.label : undefined;
  const stays = site ?? (username ? getPersonAddress(username).label : "zoonk.com");

  if (!subscription && !domain) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <GlobeIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-base font-semibold tracking-tight wrap-anywhere">
              {site ??
                t({
                  description:
                    "Beside the address of somebody's page: opens where they get one of their own, such as yourname.com.",
                  message: "Get your own address",
                })}
            </span>
            <span className="text-muted-foreground text-sm">{t("With a subscription")}</span>
          </span>
        </div>
        <SubscribeGate />
      </div>
    );
  }

  return <OwnAddresses domain={domain} site={site} stays={stays} />;
}

async function AddressContent() {
  const [t, result] = await Promise.all([getExtracted(), getOwnPage()]);
  const title = t("Your address");

  if (result.status !== "ready") {
    return (
      <AuthGatePage
        description={t("Open your page at a web address that’s yours.")}
        next="/page/domain"
        title={title}
      />
    );
  }

  return (
    <Page measure="column">
      <PageHeader>
        <PageHeaderContent>
          <PageTitle>{title}</PageTitle>
        </PageHeaderContent>
      </PageHeader>
      <Address username={result.page.username} />
    </Page>
  );
}

export default async function OwnDomainPage() {
  const t = await getExtracted();

  return (
    <div className="flex flex-col">
      <LearnPageBar back={{ href: "/page", label: t("Your page") }} />
      <Suspense fallback={<RowsSkeleton />}>
        <AddressContent />
      </Suspense>
    </div>
  );
}
