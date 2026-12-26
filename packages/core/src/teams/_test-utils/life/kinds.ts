export const toKinds = <Kind extends string>(by: Record<Kind, unknown>) =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `Object.keys` types keys as text.
  Object.keys(by) as Kind[];
