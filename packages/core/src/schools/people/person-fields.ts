import "server-only";
import { digestSecret, seal } from "../access/seal";
import { type OfficialNumber } from "../imports/existing-people";
import { toSchoolSearch } from "../official-schools/official-school";

type Name = { calledName: string | null; familyName: string | null; givenName: string };

export function toNameFields({ calledName, familyName, givenName }: Name) {
  return {
    calledName,
    familyName,
    givenName,
    searchName: toSchoolSearch(givenName, familyName, calledName),
  };
}

/** The first number finds them again, and none can be read in the table. */
export function toNumberFields(numbers: readonly OfficialNumber[]) {
  const [first] = numbers;

  return first
    ? {
        officialNumberDigest: digestSecret(first.value.replaceAll(/\W/gu, "").toUpperCase()),
        officialNumbers: seal(JSON.stringify(numbers)),
      }
    : { officialNumberDigest: null, officialNumbers: null };
}
