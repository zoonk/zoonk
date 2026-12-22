"use client";

import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { type InputLevel } from "../level-meter";
import { COPY } from "./copy";
import { type ListeningSession } from "./listening-session";
import { useReading } from "./use-heard";

const LOWEST_DB = -70;
const QUIET_DB = -50;

function levelWords({
  db,
  isClipped,
  isPlaying,
}: Pick<InputLevel, "db" | "isClipped" | "isPlaying">): string {
  if (isClipped) {
    return COPY.loud;
  }

  return isPlaying && db < QUIET_DB ? COPY.quiet : COPY.listening;
}

export function LevelBar({ session }: { session: ListeningSession }) {
  const level = useReading(session)?.level ?? { db: LOWEST_DB, isClipped: false, isPlaying: false };

  return (
    <div className="flex flex-col gap-2">
      <Meter>
        <MeterFill share={1 - level.db / LOWEST_DB} />
      </Meter>
      <p className="text-muted-foreground text-sm">{levelWords(level)}</p>
    </div>
  );
}
