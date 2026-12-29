import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageRefusal } from "@/lib/people/own-page-response";
import { getOwnDomain } from "@zoonk/core/people/addresses/own-domain";
import { type OwnDomainState } from "@zoonk/core/people/addresses/own-domain-contract";
import { MAIN_URL } from "@zoonk/utils/url";
import { NextResponse } from "next/server";

async function getDomain() {
  const result = await getOwnDomain();

  if (result.status !== "ready") {
    return ownPageRefusal(result);
  }

  const { domain } = result;

  return NextResponse.json({
    domain: domain && { hostname: domain.hostname, state: domain.state },
    manageUrl: new URL("/page/domain", MAIN_URL).toString(),
  } satisfies OwnDomainState);
}

export const GET = withApiErrorBoundary("/v1/me/page/domain", getDomain);
