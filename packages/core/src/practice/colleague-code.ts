import "server-only";
import { createHash } from "node:crypto";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { type PracticeRun } from "./practice-run";

const DIGITS = 6;
const HEX_READ = 12;

export const CODE_MS = MS_PER_HOUR;

export function toColleagueCode(runId: string): string {
  const digest = createHash("sha256").update(`colleague:${runId}`).digest("hex");

  return String(Number.parseInt(digest.slice(0, HEX_READ), 16) % 10 ** DIGITS).padStart(
    DIGITS,
    "0",
  );
}

export function readColleagueCode({
  now,
  run: { channel, createdAt, endedAt, id },
}: {
  now: Date;
  run: Pick<PracticeRun, "channel" | "createdAt" | "endedAt" | "id">;
}): string | null {
  const isOpen =
    channel === "colleague" && !endedAt && now.getTime() - createdAt.getTime() < CODE_MS;

  return isOpen ? toColleagueCode(id) : null;
}
