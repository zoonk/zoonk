import { spawn } from "node:child_process";
import { join } from "node:path";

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
      { stdio: ["ignore", "ignore", "pipe"] },
    );

    let trouble = "";
    blender.stderr.on("data", (text) => (trouble += String(text)));

    blender.on("exit", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(trouble.slice(-3000) || `Blender ended with ${code}`)),
    );
  });
}
