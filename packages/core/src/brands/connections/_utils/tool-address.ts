const LOCAL_HOSTS = new Set(["127.0.0.1", "[::1]", "localhost"]);

function hostOf(address: string): string | null {
  return URL.canParse(address) ? new URL(address).hostname.replace(/^www\./u, "") : null;
}

/**
 * Where a tool really is, since its name is only what it says about itself: the site its answer
 * goes to and, when that's this computer, the site that published it.
 */
export function readToolAddresses({
  clientId,
  redirectUri,
  uri,
}: {
  clientId: string;
  /** Where this sign-in's answer goes. The others a tool lists are only claims. */
  redirectUri?: string;
  uri: string | null;
}): string[] {
  const target = redirectUri ? hostOf(redirectUri) : null;
  const isLocal = !target || LOCAL_HOSTS.has(target);
  const isPublished = clientId.startsWith("https://");
  const publisher = isPublished ? hostOf(clientId) : uri && hostOf(uri);

  return [...new Set([!isLocal && target, publisher].filter((host) => typeof host === "string"))];
}
