export function readBearerToken(requestHeaders: Headers): string | null {
  const [scheme, token, ...rest] = requestHeaders.get("authorization")?.trim().split(/\s+/u) ?? [];

  if (scheme?.toLowerCase() !== "bearer" || !token || rest.length > 0) {
    return null;
  }

  return token;
}
