import { prisma } from "@zoonk/db";
import { writeItems } from "../src/schools/_test-utils/written-item";

/** Writes a curriculum of three items with a class ready for the first, for the browser suites. */
process.stdout.write(JSON.stringify(await writeItems()));
await prisma.$disconnect();
