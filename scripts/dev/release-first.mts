import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { releaseMark } from "./lines.mts";

if (process.argv.includes("--done")) {
  rmSync(releaseMark, { force: true });
  process.stdout.write("The line is open to everyone again.\n");
} else {
  mkdirSync(dirname(releaseMark), { recursive: true });
  writeFileSync(releaseMark, new Date().toISOString());

  process.stdout.write(
    [
      "The release goes first for three hours: no other task on this machine starts a server, build, test or check until then. What already runs keeps running.",
      "Start the release's own heavy commands with ZOONK_QUEUE_TICKET=release in front, one at a time, so they don't wait either.",
      "Run it again for three more hours, and `pnpm release:first --done` as soon as the release no longer needs this machine.",
      "",
    ].join("\n"),
  );
}
