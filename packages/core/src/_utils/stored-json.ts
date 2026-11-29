/** A value as a JSON column gives it back, to compare with what a row holds. */
export function asStoredJson(value: unknown): unknown {
  // oxlint-disable-next-line unicorn/prefer-structured-clone -- A clone keeps what a JSON column drops (undefined fields) or rewrites (dates, as strings).
  return JSON.parse(JSON.stringify(value));
}
