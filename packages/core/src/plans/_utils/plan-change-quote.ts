import { type PathEffect } from "../path/path-effect-contract";
import { hashKeyed } from "./plan-inputs-key";

export function getPathQuote(effect: PathEffect | undefined): string | null {
  return effect ? hashKeyed(effect) : null;
}
