import { text } from "node:stream/consumers";
import { closeDatabase } from "@zoonk/db";
import { writeItems } from "../src/schools/_test-utils/written-item";

/** Writes a curriculum of three items with a class ready for the first, for the browser suites. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The suite's own helper wrote it.
const asked = JSON.parse(await text(process.stdin)) as Parameters<typeof writeItems>[0] | null;
process.stdout.write(JSON.stringify(await writeItems(asked ?? {})));
await closeDatabase();
