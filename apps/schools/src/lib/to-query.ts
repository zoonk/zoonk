/** What goes after an address: only what has a value. */
export function toQuery(values: Partial<Record<string, number | string | null>>) {
  const query = new URLSearchParams(
    Object.entries(values).flatMap(([key, value]) => (value ? [[key, String(value)]] : [])),
  );

  return query.size > 0 ? (`?${query.toString()}` as const) : ("" as const);
}
