import { text } from "node:stream/consumers";
import { closeDatabase } from "@zoonk/db";
import { type SeededSchool, writeSchool } from "../src/schools/seed/write-school";

/** Writes the invented school it's given as JSON, for the browser suites, which run outside core's server code. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The suite's own helper wrote it.
const id = await writeSchool(JSON.parse(await text(process.stdin)) as SeededSchool);
process.stdout.write(id);
await closeDatabase();
