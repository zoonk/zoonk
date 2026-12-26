import { asStaff } from "../as-staff";
import { expectLife } from "./expect-life";
import { type Outside } from "./life";
import { type Script, makeScript } from "./live";

/** Longer than the longest takes with its shorter ones, on a busy computer. */
export const LIFE_MS = 120_000;
export const STAFF = "01a2a55d-0000-7000-8000-000000000001";

/** What our team does in it takes one of us. */
export async function expectScript(
  once: { name: string; script: Script },
  outside: Outside,
): Promise<void> {
  asStaff(STAFF);
  await expectLife(once, outside);
}

export async function expectSeed(seed: number, outside: Outside): Promise<void> {
  asStaff(STAFF);
  await expectLife({ name: `Life ${seed}`, script: makeScript(seed) }, outside);
}
