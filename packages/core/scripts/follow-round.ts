import { text } from "node:stream/consumers";
import { closeDatabase } from "@zoonk/db";
import { matchRound } from "../src/schools/rounds/follow-round";

/** Makes a school's copies of a test for many classes, as its workflow does, for the browser suites. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The suite's own helper wrote it.
const owed = JSON.parse(await text(process.stdin)) as { rowId: string; schoolId: string };
await matchRound({ ...owed, now: new Date() });
await closeDatabase();
