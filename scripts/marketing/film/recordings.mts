/* oxlint-disable no-await-in-loop -- Each worker makes one recording at a time. */
import { readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const WORKERS = 4;

/** Leaves one file under the name, since a recording made again can come back in another type. */
export async function saveRecording({
  audio,
  folder,
  name,
}: {
  audio: { mediaType: string; uint8Array: Uint8Array };
  folder: string;
  name: string;
}) {
  const file = `${name}.${audio.mediaType === "audio/wav" ? "wav" : "mp3"}`;
  await writeFile(join(folder, file), audio.uint8Array);

  const files = await readdir(folder);
  const older = files.filter((other) => other !== file && other.replace(/\.\w+$/u, "") === name);
  await Promise.all(older.map((other) => rm(join(folder, other))));
}

/** Every recording is paid for, so one that fails never stops the others. */
export async function recordAll<Job extends { id: string }>(
  jobs: Job[],
  record: (job: Job) => Promise<void>,
) {
  const waiting = [...jobs];
  const failed: string[] = [];

  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      for (let job = waiting.shift(); job; job = waiting.shift()) {
        try {
          await record(job);
          process.stdout.write(`${job.id}\n`);
        } catch (error) {
          failed.push(job.id);
          process.stderr.write(`${job.id} failed: ${String(error)}\n`);
        }
      }
    }),
  );

  if (failed.length > 0) {
    process.stderr.write(`Name what failed to make it again: ${failed.join(",")}\n`);
    process.exitCode = 1;
  }
}
