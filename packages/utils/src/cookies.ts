/** Await this when the next step depends on the cookie being stored before navigation or reload. */
export async function setCookie(
  name: string,
  value: string,
  /** `domain` includes its subdomains. Without it, only this host has the cookie. */
  { domain, maxAge }: { domain?: string; maxAge: number },
): Promise<void> {
  if ("cookieStore" in globalThis && globalThis.isSecureContext) {
    await globalThis.cookieStore.set({
      domain,
      expires: Date.now() + maxAge * 1000,
      name,
      path: "/",
      sameSite: "lax",
      value,
    });

    return;
  }

  const inDomain = domain ? `; domain=${domain}` : "";

  // oxlint-disable-next-line unicorn/no-document-cookie -- Where the Cookie Store API is missing or the page isn't a secure context.
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; max-age=${maxAge}${inDomain}; path=/; samesite=lax`;
}

function decodeCookieValue(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Reads `document.cookie`, so never an httpOnly cookie. */
export function readCookie(name: string): string | null {
  const prefix = `${encodeURIComponent(name)}=`;
  const entry = document.cookie.split(/;\s*/u).find((cookie) => cookie.startsWith(prefix));

  return entry === undefined ? null : decodeCookieValue(entry.slice(prefix.length));
}
