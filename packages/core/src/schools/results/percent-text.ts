const TENTHS = 1000;

/** A share as a table's cell says it, for whoever reads it with a program. Empty when it isn't said. */
export const toPercentText = (share: number | null) =>
  share === null ? "" : String(Math.round(share * TENTHS) / 10);
