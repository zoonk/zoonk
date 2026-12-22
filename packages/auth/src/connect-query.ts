import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";

/** The provider signs what a tool asked for and lets it wait ten minutes for an answer. */
export async function isSignedConnectQuery(oauthQuery: string): Promise<boolean> {
  const { auth } = await import("@zoonk/auth");
  const { secret } = await auth.$context;
  return verifyOAuthQueryParams(oauthQuery, secret);
}
