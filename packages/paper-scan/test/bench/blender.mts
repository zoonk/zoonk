import { spawn } from "node:child_process";
import { readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

const BLENDER = "/Applications/Blender.app/Contents/MacOS/Blender";
const RENDER = join(import.meta.dirname, "../../../../scripts/dev/render.mts");
const SUSPECT_MS = 10_000;

/** Blender takes its turn on the GPU like every other render on this machine. */
export async function runBlender({
  out,
  plans,
  script,
}: {
  out: string;
  plans: string[];
  script: string;
}) {
  const runs = await Promise.allSettled(plans.map((plan) => runOne({ plan, script })));
  const failed = runs.find((run) => run.status === "rejected");

  if (failed) {
    removeLatestPictures(out);
    throw failed.reason;
  }
}

function runOne({ plan, script }: { plan: string; script: string }) {
  return new Promise<void>((resolve, reject) => {
    const blender = spawn(
      process.execPath,
      [
        RENDER,
        BLENDER,
        "--background",
        "--factory-startup",
        "--python-exit-code",
        "1",
        "--python",
        join(import.meta.dirname, script),
        "--",
        plan,
      ],
      { stdio: ["ignore", "ignore", "inherit"] },
    );

    blender.on("exit", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error("Blender stopped early. Run the bench again for the pictures it left."));
      }
    });
  });
}

/** A picture saved as the GPU dropped its work can look complete and be wrong. */
function removeLatestPictures(folder: string) {
  for (const name of readdirSync(folder).filter((file) => file.endsWith(".jpg"))) {
    const path = join(folder, name);

    if (Date.now() - statSync(path).mtimeMs < SUSPECT_MS) {
      rmSync(path);
    }
  }
}
