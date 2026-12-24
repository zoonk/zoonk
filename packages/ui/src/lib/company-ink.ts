import { contrastBetween, luminance } from "./contrast";

const HEX = 16;
const COLOR = /^#(?<red>[\da-f]{2})(?<green>[\da-f]{2})(?<blue>[\da-f]{2})$/iu;

/** Black or white letters, whichever reads on a company's own `#rrggbb`. CSS can't decide it for `next/og`. */
export function getCompanyInk(color: string): "#000000" | "#ffffff" {
  const { blue = "", green = "", red = "" } = COLOR.exec(color)?.groups ?? {};

  const value = luminance({
    blue: Number.parseInt(blue, HEX),
    green: Number.parseInt(green, HEX),
    red: Number.parseInt(red, HEX),
  });

  return contrastBetween(value, 0) > contrastBetween(value, 1) ? "#000000" : "#ffffff";
}
