import "server-only";
import { runSchoolCapability } from "@zoonk/core/schools/access/run-school-capability";
import { seeTalk } from "@zoonk/core/schools/safety/asks";
import { countAsks } from "@zoonk/core/schools/safety/see-asks";
import { io } from "next/cache";
import { type z } from "zod";

export type Talk = z.output<typeof seeTalk.output>;

/** Read now and never kept: who knows and who's coming change by the minute. */
export async function readTalk(personId: string): Promise<Talk | null> {
  await io();
  const outcome = await runSchoolCapability({ capability: seeTalk, sent: { personId } });
  return outcome.status === "ready" ? seeTalk.output.parse(outcome.data) : null;
}

/** How many students wait for this person. It names nobody. */
export async function readAskCount(schoolId: string): Promise<number> {
  await io();
  const outcome = await runSchoolCapability({ capability: countAsks, sent: { schoolId } });
  return outcome.status === "ready" ? countAsks.output.parse(outcome.data).waiting : 0;
}
