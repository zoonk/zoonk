import { text } from "node:stream/consumers";
import { z } from "zod";
import { matchRound } from "../src/schools/rounds/follow-round";

/** Gives a school's classes their copies of a test for many classes, which a workflow does in the apps. For E2E only. */
const input = z
  .strictObject({ roundId: z.uuid(), schoolId: z.uuid() })
  .parse(JSON.parse(await text(process.stdin)));

await matchRound({ now: new Date(), rowId: input.roundId, schoolId: input.schoolId });
process.exit(0);
