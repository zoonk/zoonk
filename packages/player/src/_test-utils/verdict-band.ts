import { page } from "vitest/browser";

export function verdict() {
  return page.getByRole("region", { name: "Answer feedback" });
}

/**
 * The bar grows for 200ms as a verdict opens, moving the verdict's own controls and any row a test
 * placed. Its first frames look still, so a press sent then lands where the control no longer is.
 */
export async function verdictRisen() {
  const band = verdict().element().closest("[data-slot=bottom-bar-band]");
  await Promise.all(band?.getAnimations().map((rise) => rise.finished) ?? []);
}
