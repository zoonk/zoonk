import { type DataTableSearchRequest } from "@zoonk/ai/tasks/data-tables/find-data-table";
import { normalizeString } from "@zoonk/utils/string";
import { toRegistrableDomain } from "../products/product-keys";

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

/**
 * The request with only domains a publisher can own. A suffix or a shared platform would let
 * anyone's file pass as official, so a lookup never trusts one.
 */
export function withPublisherDomains<Request extends KeyFields>(request: Request): Request {
  return {
    ...request,
    officialDomains: request.officialDomains.filter((domain) => toRegistrableDomain(domain)),
  };
}

/** Lessons and sets naming the same data at once join one run. */
export function getDataTableLookupToken(request: KeyFields): string {
  return `data-table:${toDataTableKey(request)}`;
}

/** Data can be looked up only with its publisher, publication, measure, period and official sites. */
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
