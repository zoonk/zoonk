import { type DataTableSearchRequest } from "@zoonk/ai/tasks/data-tables/find-data-table";
import { normalizeString } from "@zoonk/utils/string";
import { toRegistrableDomain } from "../products/registrable-domain";

type KeyFields = Pick<
  DataTableSearchRequest,
  | "country"
  | "geography"
  | "language"
  | "measure"
  | "officialDomains"
  | "period"
  | "population"
  | "publication"
  | "publisher"
>;

function normalizePart(part: string | null): string {
  return normalizeString(part ?? "")
    .replaceAll(/[^\p{L}\p{N}<=>≤≥+−%-]+/gu, " ")
    .replaceAll(/\s*(?<symbol>[<=>≤≥+−%-])\s*/gu, "$<symbol>")
    .trim();
}

/**
 * The registrable domains a request trusts, sorted: a bare suffix (`com`, `gov.br`) or a shared
 * platform (`github.io`) is no publisher's site, so it's dropped.
 */
function toPublisherDomains(domains: readonly string[]): string[] {
  return [...new Set(domains.flatMap((domain) => toRegistrableDomain(domain) ?? []))].toSorted();
}

/**
 * Requests written apart (case, accents, punctuation) for the same data share one key. The trusted
 * domains are part of it, so a request naming other sites never fills the publisher's row.
 */
export function toDataTableKey(request: KeyFields): string {
  const parts = [
    request.country.toUpperCase(),
    request.language.toLowerCase(),
    request.publisher,
    request.publication,
    request.measure,
    request.population,
    request.geography,
    request.period,
  ].map((part) => normalizePart(part));

  return [...parts, toPublisherDomains(request.officialDomains).join(",")].join("|");
}

function withPublisherDomains<Request extends KeyFields>(request: Request): Request {
  return {
    ...request,
    officialDomains: request.officialDomains.filter((domain) => toRegistrableDomain(domain)),
  };
}

function getDataTableLookupToken(request: KeyFields): string {
  return `data-table:${toDataTableKey(request)}`;
}

export function canLookUpDataTable(request: DataTableSearchRequest): boolean {
  return (
    /^[A-Za-z]{2}$/u.test(request.country) &&
    /^[a-z]{2,3}(?:-[a-z0-9]{2,4})?$/iu.test(request.language) &&
    [request.publisher, request.publication, request.measure, request.period].every((part) =>
      /[\p{L}\p{N}]/u.test(normalizePart(part)),
    ) &&
    toPublisherDomains(request.officialDomains).length > 0 &&
    request.queries.length > 0
  );
}

export type DataTableLookup = { request: DataTableSearchRequest; token: string };

/**
 * Each request worth looking up, once, trusting only its publisher's own sites, with the token its
 * lookup run claims. A step builds these, since every workflow run evaluates whatever workflow code
 * imports, and the public suffix list behind publisher domains is the heaviest of it.
 */
export function listDataTableLookups(
  requests: readonly DataTableSearchRequest[],
): DataTableLookup[] {
  const trusted = requests.map((request) => withPublisherDomains(request));
  const unique = new Map(trusted.map((request) => [getDataTableLookupToken(request), request]));

  return [...unique].flatMap(([token, request]) =>
    canLookUpDataTable(request) ? [{ request, token }] : [],
  );
}
