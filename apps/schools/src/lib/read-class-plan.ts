import "server-only";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getPlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { readClassAddress } from "./read-class-address";

/** A class and what it has planned, for the pages that plan it, with what their address says. */
export async function readClassPlan(props: Parameters<typeof readClassAddress>[0]) {
  const address = await readClassAddress(props);
  const { classId } = address;
  const [seen, planned] = await Promise.all([getClass({ classId }), getPlanList({ classId })]);
  return { ...address, planned, seen };
}
