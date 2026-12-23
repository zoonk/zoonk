import { text } from "node:stream/consumers";
import { prisma } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { type SeededSchool, writeSchool } from "../src/schools/seed/write-school";

/** Writes the invented school it's given as JSON, for the browser suites, which run outside core's server code. */
async function main() {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The suite's own helper wrote it.
  const id = await writeSchool(JSON.parse(await text(process.stdin)) as SeededSchool);
  process.stdout.write(id);
}

main()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch((error: unknown) => {
    reportFailure("The school wasn't written", { error });
    process.exit(1);
  });
