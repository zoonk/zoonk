import "server-only";
import { z } from "zod";
import { digestSecret, seal } from "../access/seal";
import { toNumberKey } from "../imports/compare-people";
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
        officialNumberDigest: digestSecret(toNumberKey(first.value)),
        officialNumbers: seal(JSON.stringify(numbers)),
      }
    : { officialNumberDigest: null, officialNumbers: null };
}

const MOST_NUMBERS = 6;

export const numbersSchema = z
  .array(
    z
      .object({ label: z.string().trim().min(1).max(60), value: z.string().trim().min(1).max(60) })
      .meta({ id: "PersonNumber" }),
  )
  .max(MOST_NUMBERS);
