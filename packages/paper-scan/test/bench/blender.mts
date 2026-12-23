import { spawn } from "node:child_process";
import { join } from "node:path";

const STALL_MS = 120_000;
const BLENDER = "/Applications/Blender.app/Contents/MacOS/Blender";

export function runBlender({ plan, script }: { plan: string; script: string }) {
  return new Promise<void>((resolve, reject) => {
    const blender = spawn(
      BLENDER,
      [
        "--background",
        "--factory-startup",
        "--python-exit-code",
        "1",
        "--python",
        join(import.meta.dirname, script),
        "--",
        plan,
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );

    const end = () => blender.kill("SIGKILL");
    process.once("exit", end);

    // Blender says when each picture is saved. A lost GPU job leaves it waiting for good.
    const stop = () => {
      end();
      reject(new Error(`Blender stopped drawing. Run it again for what's missing in ${plan}.`));
    };

    let stall = setTimeout(stop, STALL_MS);

    blender.stdout.on("data", () => {
      clearTimeout(stall);
      stall = setTimeout(stop, STALL_MS);
    });

    let trouble = "";
    blender.stderr.on("data", (text) => (trouble += String(text)));

    blender.on("exit", (code) => {
      clearTimeout(stall);
      process.off("exit", end);

      if (code === 0) {
        resolve();
      } else {
        reject(new Error(trouble.slice(-3000) || `Blender ended with ${code}`));
      }
    });
  });
}
