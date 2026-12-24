import { ClaimClient } from "@/components/claim-client";
import { ClaimRoom } from "@/components/claim-room";
import { CLAIM_METHODS, type ClaimMethod } from "@/lib/claim-methods";
import { getClaimedSite } from "@/lib/site";
import { getClaimAccount, getProvenEmail } from "@zoonk/core/brands/pages/claim-sign-in";
import { SETUP_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/claim">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return { robots: { follow: false, index: false }, title: t("Show it’s your website") };
}

function readField(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

function readMethod(value: string | string[] | undefined): ClaimMethod | null {
  return CLAIM_METHODS.find((method) => method === value) ?? null;
}

async function Claim({ searchParams }: Pick<Props, "searchParams">) {
  const [site, query] = await Promise.all([getClaimedSite(), searchParams]);
  const { claimed, organizationId, state, website } = site;

  if (isPrivateSite(site) && (await getLearnerSession())) {
    return redirect({ href: SETUP_PATH, locale: await getAppLocale() });
  }

  if (state === "reading" || state === "refused" || !website) {
    return redirect({ href: "/", locale: await getAppLocale() });
  }

  const emailAllowed = !claimed && (state === "found" || state === "ready");

  const [account, provenEmail] = await Promise.all([
    getClaimAccount(organizationId),
    emailAllowed ? getProvenEmail(organizationId) : null,
  ]);

  return (
    <ClaimClient
      account={account}
      emailAllowed={emailAllowed}
      hasOwner={claimed}
      initial={{
        method: readMethod(query.method),
        name: readField(query.name) ?? provenEmail?.split("@")[0] ?? "",
      }}
      provenEmail={provenEmail}
      website={website}
    />
  );
}

export default function ClaimPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<ClaimRoom />}>
      <Claim searchParams={searchParams} />
    </Suspense>
  );
}
