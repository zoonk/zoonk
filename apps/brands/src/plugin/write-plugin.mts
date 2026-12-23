import { join, resolve } from "node:path";
import { writePlugin } from "./plugin-folder.ts";

const to = resolve(
  process.env.INIT_CWD ?? ".",
  process.argv[2] ?? join(import.meta.dirname, "../../dist/plugin"),
);

await writePlugin(to);
process.stdout.write(`${to}\n`);
