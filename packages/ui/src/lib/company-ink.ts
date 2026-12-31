import { readOklab } from "./oklab";

const LIGHT = 0.71;

/** Black or white letters, whichever reads on a company's own `#rrggbb`. CSS can't decide it for `next/og`. */
export function getCompanyInk(color: string): "#000000" | "#ffffff" {
  return (readOklab(color)?.lightness ?? 0) > LIGHT ? "#000000" : "#ffffff";
}
