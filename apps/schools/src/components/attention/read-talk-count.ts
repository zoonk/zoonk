import "server-only";
import { runSchoolCapability } from "@zoonk/core/schools/access/run-school-capability";
import { countToTalk } from "@zoonk/core/schools/attention/see-to-talk";
import { io } from "next/cache";

/** How many students wait for the week's talk. Read now and never kept, though it names nobody. */
export async function readTalkCount(schoolId: string): Promise<number> {
  await io();
  const outcome = await runSchoolCapability({ capability: countToTalk, sent: { schoolId } });
  return outcome.status === "ready" ? countToTalk.output.parse(outcome.data).waiting : 0;
}
