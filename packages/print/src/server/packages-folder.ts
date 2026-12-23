import { join } from "node:path";

/** Every app and package sits two folders below the root, and an app that prints traces the files read from here (`next.config.ts`). */
export const PACKAGES = join(process.cwd(), "../../packages");
