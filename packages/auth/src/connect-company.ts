import { AsyncLocalStorage } from "node:async_hooks";
import { getString } from "@zoonk/utils/json";
import { SITE_SCOPE } from "./site-login";

/**
 * The provider asks which company a connection is for without saying who picked it, so the pick
 * travels beside the call. Only core sets it, after checking the person is in that company: a
 * consent posted straight to the provider names none and is refused.
 */
const chosenCompany = new AsyncLocalStorage<string>();

export function readChosenCompany(): string | undefined {
  return chosenCompany.getStore();
}

/** Every login through a browser but a company site's own is a tool that works for one company. */
export function needsCompany(scopes: readonly string[]): boolean {
  return !scopes.includes(SITE_SCOPE);
}

async function answer({
  accept,
  headers,
  oauthQuery,
}: {
  accept: boolean;
  headers: Headers;
  oauthQuery: string;
}): Promise<string | null> {
  const { auth } = await import("@zoonk/auth");

  const result = await auth.api.oauth2Consent({
    body: { accept, oauth_query: oauthQuery },
    headers,
  });

  return getString(result, "url");
}

/** Lets a tool in for one company. Returns the tool's own address, with its code. */
export function acceptConnection({
  headers,
  oauthQuery,
  organizationId,
}: {
  headers: Headers;
  oauthQuery: string;
  organizationId: string;
}): Promise<string | null> {
  return chosenCompany.run(organizationId, () => answer({ accept: true, headers, oauthQuery }));
}

export function refuseConnection(request: {
  headers: Headers;
  oauthQuery: string;
}): Promise<string | null> {
  return answer({ ...request, accept: false });
}
