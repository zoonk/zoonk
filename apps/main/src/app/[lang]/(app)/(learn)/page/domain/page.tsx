import { getActiveSubscription } from "@zoonk/core/auth/subscription";
import { getOwnDomain } from "@zoonk/core/people/addresses/own-domain";
import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { getOwnPage } from "@zoonk/core/people/profile/get-own-page";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Page, PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { SubscribeGate } from "@zoonk/learn/_components/subscribe-gate";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { AuthGatePage } from "@zoonk/learner-web/components/auth-gate";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { ConnectOwnDomain, OwnDomainClient } from "./own-domain-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your address") };
}

/** The one they always have, which stays whatever happens to a domain of their own. */
function ZoonkAddress({ label }: { label: string }) {
  return (
    <ListGroup>
      <ListRow className="items-center">
        <ListRowLeading>
          <DoneMark />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle className="wrap-anywhere">{label}</ListRowTitle>
        </ListRowContent>
      </ListRow>
    </ListGroup>
  );
}

async function Address({ addresses }: Pick<OwnPage, "addresses">) {
  const [t, own, subscription] = await Promise.all([
    getExtracted(),
    getOwnDomain(),
    getActiveSubscription(),
  ]);

  const domain = own.status === "ready" ? own.domain : null;
  const site = addresses?.site?.label;
  const stays = site ?? addresses?.page.label ?? "zoonk.com";

  if (!subscription && !domain) {
    return <SubscribeGate title={t("An address of your own comes with Plus")} />;
  }

  return (
    <>
      {site && <ZoonkAddress label={site} />}
      {domain ? <OwnDomainClient domain={domain} stays={stays} /> : <ConnectOwnDomain />}
    </>
  );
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
      <Address addresses={result.page.addresses} />
    </Page>
  );
}

export default async function OwnDomainPage() {
  const t = await getExtracted();

  return (
    <div className="flex flex-col gap-8">
      <LearnPageBar back={{ href: "/page", label: t("Your page") }} />
      <Suspense fallback={<RowsSkeleton />}>
        <AddressContent />
      </Suspense>
    </div>
  );
}
