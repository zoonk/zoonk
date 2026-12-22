import { FRAME, LEVEL } from "./listening-constants";

export type InputLevel = {
  /** Loudness of the newest samples: 0 is the loudest the microphone can take. */
  db: number;
  isClipped: boolean;
  /** Loud enough, for this room and this player, to be worth judging. */
  isPlaying: boolean;
  /** Over the quietest moment just before, so a new strum stands out from one still ringing. */
  riseDb: number;
};

const DB_PER_TENFOLD = 20;

export function createLevelMeter(sampleRate: number) {
  const hopSeconds = FRAME.hop / sampleRate;
  const smoothing = hopSeconds;
  let loudest: number = LEVEL.silenceDb;
  let room = 0;
  let clippedShare = 0;
  const recent: number[] = [];

  return (hop: Float64Array): InputLevel => {
    let energy = 0;
    let clipped = 0;

    for (const sample of hop) {
      energy += sample * sample;
      clipped += Math.abs(sample) >= LEVEL.clippedValue ? 1 : 0;
    }

    const rms = Math.sqrt(energy / hop.length);
    const db = Math.max(LEVEL.silenceDb, DB_PER_TENFOLD * Math.log10(rms));
    room = Math.min(db, room + LEVEL.roomRiseDbPerSecond * hopSeconds);
    loudest = Math.max(db, loudest - LEVEL.loudestFallDbPerSecond * hopSeconds);
    recent.push(db);

    if (recent.length > LEVEL.riseHops) {
      recent.shift();
    }

    clippedShare += (clipped / hop.length - clippedShare) * smoothing;

    return {
      db,
      isClipped: clippedShare > LEVEL.clippedShare,
      isPlaying:
        db > LEVEL.quietDb && db > room + LEVEL.overRoomDb && db > loudest - LEVEL.underLoudestDb,
      riseDb: Math.max(...recent) - Math.min(...recent),
    };
  };
}
