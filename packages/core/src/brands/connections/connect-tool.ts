import "server-only";
import { isBrandScope } from "@zoonk/auth/brand-access-contract";
import { acceptConnection, refuseConnection } from "@zoonk/auth/connect-company";
import { isSignedConnectQuery } from "@zoonk/auth/connect-query";
import { prisma } from "@zoonk/db";
import { headers } from "next/headers";
import { type CompanyProduct, getCompanyEditor } from "../../companies/get-company-editor";
import { getMyCompanies as getMyTeams } from "../../teams/company/my-companies";
import { getSession } from "../../users/get-session";
import { getMyCompanies } from "../sites/companies";
import { readToolAddresses } from "./_utils/tool-address";

type ConnectCompany = {
  color: string | null;
  id: string;
  logo: string | null;
  name: string;
  product: CompanyProduct;
};

type ConnectRequest =
  | { status: "expired" }
  | { status: "login" }
  | {
      /** One company can have a public page and a team here, and a tool works for one of the two. */
      companies: ConnectCompany[];
      status: "ready";
      tool: { addresses: string[]; name: string };
      user: { image?: string | null; name: string };
    };

/**
 * What a tool's sign-in page shows. `oauthQuery` is the page's own query, signed by the provider for
 * ten minutes, so an address someone made up shows nothing.
 */
export async function getConnectRequest(oauthQuery: string): Promise<ConnectRequest> {
  const [isSigned, account] = await Promise.all([isSignedConnectQuery(oauthQuery), getSession()]);

  if (!isSigned) {
    return { status: "expired" };
  }

  if (!account || account.user.isAnonymous) {
    return { status: "login" };
  }

  const query = new URLSearchParams(oauthQuery);
  const clientId = query.get("client_id") ?? "";

  const [client, mine, teams] = await Promise.all([
    prisma.oauthClient.findUnique({ where: { clientId } }),
    getMyCompanies(),
    getMyTeams(),
  ]);

  if (!client || !client.scopes.some((scope) => isBrandScope(scope)) || !mine) {
    return { status: "expired" };
  }

  const addresses = readToolAddresses({
    clientId,
    redirectUri: query.get("redirect_uri") ?? "",
    uri: client.uri,
  });

  return {
    companies: [
      ...mine.companies.map(({ color, id, logo, name }) => ({
        color,
        id,
        logo,
        name,
        product: "brands" as const,
      })),
      // Whoever only learns there has nothing an AI could read for them.
      ...(teams?.companies ?? [])
        .filter(({ role }) => role !== "learns")
        .map(({ color, id, logo, name }) => ({ color, id, logo, name, product: "teams" as const })),
    ],
    status: "ready",
    tool: { addresses, name: client.name || addresses[0] || clientId },
    user: { image: account.user.image, name: account.user.name },
  };
}

/**
 * Lets a tool work for one company this person is in, or turns it away. `url` is the tool's own
 * address, which hears the answer.
 */
export async function decideConnection({
  oauthQuery,
  organizationId,
}: {
  oauthQuery: string;
  /** Null turns the tool away. */
  organizationId: string | null;
}): Promise<{ status: "done"; url: string } | { status: "expired" | "notFound" | "unauthorized" }> {
  if (!(await isSignedConnectQuery(oauthQuery))) {
    return { status: "expired" };
  }

  const request = { headers: await headers(), oauthQuery };

  if (organizationId === null) {
    const url = await refuseConnection(request);
    return url ? { status: "done", url } : { status: "expired" };
  }

  const actor = await getCompanyEditor({ organizationId, role: "member" });

  if (actor.status !== "ready") {
    return { status: actor.status === "unauthorized" ? "unauthorized" : "notFound" };
  }

  const url = await acceptConnection({ ...request, organizationId: actor.organizationId });
  return url ? { status: "done", url } : { status: "expired" };
}
