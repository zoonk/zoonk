import { getSiteHost } from "@zoonk/utils/site-host";
import { toLettersAndDigits } from "@zoonk/utils/string";

export type SourceLookupKind = "law" | "guideline";

export function getLookupTopic(kind: SourceLookupKind): "guideline" | "regulation" {
  return kind === "law" ? "regulation" : "guideline";
}

/**
 * A law's `issuer` is its country's ISO 3166-1 alpha-2 code; a guideline's is its publisher, and its
 * `name` is its subject, never an edition, so the lookup finds whichever edition is current.
 */
export type SourceRequest = {
  issuer: string;
  kind: SourceLookupKind;
  language: string;
  name: string;
  officialDomains: readonly string[];
  searchTerms: readonly string[];
};

export type SourceSearchPlan = Pick<SourceRequest, "officialDomains" | "searchTerms"> & {
  queries: readonly string[];
};

export type SourceToLookUp = SourceRequest & { queries: readonly string[] };

export function toSourceLookupKey(
  source: Pick<SourceRequest, "issuer" | "kind" | "language" | "name">,
) {
  return {
    issuer: source.kind === "law" ? source.issuer : toLettersAndDigits(source.issuer),
    kind: source.kind,
    language: source.language,
    name: toLettersAndDigits(source.name),
  };
}

/** Lessons and practice sets naming the same document at once join one run. */
export function getSourceLookupToken(
  source: Pick<SourceRequest, "issuer" | "kind" | "language" | "name">,
): string {
  const { issuer, kind, language, name } = toSourceLookupKey(source);
  return `source-lookup:${kind}:${issuer}:${language}:${name}`;
}

export function canLookUpSource(source: SourceRequest): boolean {
  const { issuer, name } = toSourceLookupKey(source);

  return (
    (source.kind === "law" ? /^[A-Z]{2}$/u.test(issuer) : issuer.length > 0) &&
    /^[a-z]{2,3}(?:-[a-z0-9]{2,4})?$/iu.test(source.language) &&
    name.length > 0 &&
    source.officialDomains.length > 0
  );
}

/** The address's path is part of the site for agencies that share a host, such as "gov.br/anpd". */
function isOnSite({ domain, url }: { domain: string; url: string }): boolean {
  const host = getSiteHost(url);
  const [siteHost, ...path] = domain.split("/");

  if (path.length === 0) {
    return host === domain || Boolean(host?.endsWith(`.${domain}`));
  }

  const { pathname } = new URL(url);
  return host === siteHost && `${pathname.toLowerCase()}/`.startsWith(`/${path.join("/")}/`);
}

/**
 * `domains` carry no scheme or `www.`, as research plans keep them: "planalto.gov.br" takes
 * "www4.planalto.gov.br", and "gov.br/anpd" only its own pages on "gov.br".
 */
export function isOfficialSite({
  domains,
  url,
}: {
  domains: readonly string[];
  url: string | null;
}): boolean {
  return (
    url !== null &&
    URL.canParse(url) &&
    domains.some((domain) => isOnSite({ domain: domain.toLowerCase(), url }))
  );
}
