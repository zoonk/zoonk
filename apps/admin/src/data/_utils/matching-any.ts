import { type SQL } from "@zoonk/db";

/** A list's filter, which `matching` refuses while nothing is chosen: then every row counts. */
export function matchingAny<Where extends object>(
  toCondition: (where: Where) => SQL,
  where: Where,
): SQL | undefined {
  return Object.keys(where).length > 0 ? toCondition(where) : undefined;
}
