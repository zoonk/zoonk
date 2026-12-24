import { ClaimClient } from "@/components/claim-client";
import { ClaimRoom } from "@/components/claim-room";
import { CLAIM_METHODS, type ClaimMethod } from "@/lib/claim-methods";
import { getCompanySite } from "@/lib/site";
import { listPageNames } from "@zoonk/core/brands/pages/address";
import { getProvenEmail } from "@zoonk/core/brands/pages/claim-sign-in";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/claim">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    robots: { follow: false, index: false },
    title: t({
      description: "Title of the page where someone takes over the page we made for their company.",
      message: "Make this page yours",
    }),
  };
}

function readField(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

function readMethod(value: string | string[] | undefined): ClaimMethod | null {
  return CLAIM_METHODS.find((method) => method === value) ?? null;
}

async function Claim({ searchParams }: Pick<Props, "searchParams">) {
  const [site, session, query] = await Promise.all([
    getCompanySite(),
    getLearnerSession(),
    searchParams,
  ]);

  const canClaim = ["needsProof", "ready", "unreadable"].includes(site.state);

  if (!canClaim || !site.website) {
    return redirect({ href: "/", locale: await getAppLocale() });
  }

  const { name, organizationId, slug, website } = site;
  const account = session && !session.user.isAnonymous ? session.user : null;
  const emailAllowed = site.state === "ready" && !site.claimed;

  const [names, provenEmail] = await Promise.all([
    site.claimed ? null : listPageNames({ domain: website, name, organizationId, slug }),
    account && emailAllowed ? getProvenEmail(organizationId) : null,
  ]);

  const addresses = names ?? [];
  const asked = readField(query.slug);

  return (
    <ClaimClient
      account={account && { email: account.email, name: account.name }}
      addresses={addresses}
      emailAllowed={emailAllowed}
      hasOwner={site.claimed}
      initial={{
        method: readMethod(query.method),
        name: readField(query.name) ?? provenEmail?.split("@")[0] ?? "",
        slug: asked && addresses.includes(asked) ? asked : (addresses[0] ?? slug),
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
