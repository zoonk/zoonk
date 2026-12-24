/** A CELEX number writes an act’s own number with at least this many digits. */
const CELEX_DIGITS = 4;

const EUR_LEX =
  /^https:\/\/eur-lex\.europa\.eu\/eli\/(?<type>dir|reg)\/(?<year>\d{4})\/(?<number>\d+)\/(?<version>oj|\d{4}-\d{2}-\d{2})$/u;

type Act = {
  /** Without the digit that says what the text is: 3 is the act as adopted, 0 one with its amendments in it. */
  number: string;
  /** The day of a version with its amendments, or null for the act as adopted. */
  version: string | null;
};

function readAct(url: string): Act | null {
  const { number = "", type, version = "", year } = EUR_LEX.exec(url)?.groups ?? {};

  return type
    ? {
        number: `${year}${type === "reg" ? "R" : "L"}${number.padStart(CELEX_DIGITS, "0")}`,
        version: version === "oj" ? null : version.replaceAll("-", ""),
      }
    : null;
}

/**
 * EUR-Lex answers scripts with a challenge, whatever the address. The Publications Office's open service holds the
 * same texts under their CELEX number and says when one doesn't exist.
 *
 * @lintignore Knip's production run doesn't see the script that checks the cards' links.
 */
export function getActAddress(url: string): string | null {
  const act = readAct(url);
  const celex = act && (act.version ? `0${act.number}-${act.version}` : `3${act.number}`);
  return celex && `https://publications.europa.eu/resource/celex/${celex}`;
}

/**
 * An act's own page never changes: an amendment is another act, and the text with it another version at another
 * address. So what's read again is the list of all that amends, corrects or consolidates it.
 */
export function getActHistoryAddress(url: string): string | null {
  const act = readAct(url);

  if (!act) {
    return null;
  }

  const query = `PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
SELECT DISTINCT ?text WHERE {
  ?act cdm:resource_legal_id_celex "3${act.number}"^^xsd:string .
  { ?work cdm:act_consolidated_consolidates_resource_legal ?act }
  UNION { ?work cdm:resource_legal_amends_resource_legal ?act }
  UNION { ?work cdm:resource_legal_corrects_resource_legal ?act }
  ?work cdm:resource_legal_id_celex ?text .
  FILTER(!STRSTARTS(STR(?text), "0") || STRSTARTS(STR(?text), "0${act.number}"))
} ORDER BY ?text`;

  const address = new URL("https://publications.europa.eu/webapi/rdf/sparql");
  address.search = new URLSearchParams({ format: "text/csv", query }).toString();
  return address.toString();
}
