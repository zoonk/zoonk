import { asStaff } from "../as-staff";
import { expectLife } from "./expect-life";
import { type Script, type Stripe, makeScript } from "./live";

/** Longer than the longest takes with its shorter ones, on a busy computer. */
export const LIFE_MS = 120_000;
export const STAFF = "01a2a55d-0000-7000-8000-000000000001";

/** What our team does in it takes one of us. */
export async function expectScript(
  once: { name: string; script: Script },
  stripe: Stripe,
): Promise<void> {
  asStaff(STAFF);
  await expectLife(once, stripe);
}

export async function expectSeed(seed: number, stripe: Stripe): Promise<void> {
  asStaff(STAFF);
  await expectLife({ name: `Life ${seed}`, script: makeScript(seed) }, stripe);
}
