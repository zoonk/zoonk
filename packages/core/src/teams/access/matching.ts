import { matching as plainMatching } from "@zoonk/db";
import { stillHere } from "./still-here";

export type Where = Record<string, unknown>;

const NOTHING: Where = { organizationId: { in: [] } };

export function isPlain(value: unknown): value is Where {
  return typeof value === "object" && value !== null && value.constructor === Object;
}

function closeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((one) => closeValue(one));
  }

  return isPlain(value) ? closeWhere(value) : value;
}

const asksWhoIsHere = ({ leftOn }: Where): boolean => isPlain(leftOn) && leftOn.isNull === true;

/**
 * What a filter means at any depth. Drizzle throws at an empty `OR`, and whoever asks for nobody finds nobody. Whoever
 * asks who hasn't left finds nobody whose last day passed (`stillHere`).
 */
export function closeWhere(where: Where): Where {
  const { OR, ...others } = where;

  const closed = Object.fromEntries(
    Object.entries(others).map(([key, value]) => [key, closeValue(value)]),
  );

  const conditions = [
    ...(Array.isArray(OR) && OR.length === 0 ? [NOTHING] : []),
    ...(asksWhoIsHere(where) ? [stillHere()] : []),
  ];

  const found = Array.isArray(OR) && OR.length > 0 ? { ...closed, OR: closeValue(OR) } : closed;
  return conditions.length > 0 ? { AND: [found, ...conditions] } : found;
}

/**
 * `matching` from `@zoonk/db`, for a condition on who's there: it means what the same filter means in a read. Lint
 * keeps the plain one off these tables.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The same names, each with the same type.
export const matching = Object.fromEntries(
  Object.entries(plainMatching).map(([name, match]) => [
    name,
    (filter: Where): unknown => Reflect.apply(match, undefined, [closeWhere(filter)]),
  ]),
) as unknown as typeof plainMatching;
