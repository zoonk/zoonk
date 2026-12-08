const GOVERNMENT_LABELS = new Set(["go", "gob", "gouv", "gov", "govt"]);
const COUNTRY_CODE_LENGTH = 2;
const SHORT_SECOND_LEVEL = 3;

function toHost(url: string | null): string | null {
  return url
    ? (URL.parse(url)
        ?.hostname.toLowerCase()
        .replace(/^www\./u, "") ?? null)
    : null;
}

function toSite(host: string): string {
  const labels = host.split(".");
  const [tld = "", second = ""] = labels.toReversed();

  const keeps =
    labels.length > 2 && tld.length === COUNTRY_CODE_LENGTH && second.length <= SHORT_SECOND_LEVEL
      ? 3
      : 2;

  return labels.slice(-keeps).join(".");
}

function isGovernmentHost(host: string): boolean {
  const [tld = "", second = ""] = host.split(".").toReversed();
  return tld === "gov" || (tld.length === COUNTRY_CODE_LENGTH && GOVERNMENT_LABELS.has(second));
}

/** A timetable counts only from the exam's own sites (its notice's and sources') or a government's. */
export function isOfficialHost({
  knownUrls,
  url,
}: {
  knownUrls: readonly (string | null)[];
  url: string | null;
}): boolean {
  const host = toHost(url);

  if (!host) {
    return false;
  }

  const sites = knownUrls.flatMap((known) => {
    const knownHost = toHost(known);
    return knownHost ? [toSite(knownHost)] : [];
  });

  return isGovernmentHost(host) || sites.includes(toSite(host));
}
