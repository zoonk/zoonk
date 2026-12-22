export const SEMITONES = 12;
export const A4_MIDI = 69;
export const A4_HZ = 440;
export const CENTS = 100;

/** In samples, the same at every sample rate: a hop is about 11 ms, a pitch window about 90 ms. */
export const FRAME = {
  history: 65_536,
  hop: 512,
  onsetWindow: 2048,
  pitchWindow: 4096,
  spectrumWindow: 16_384,
} as const;

export const LEVEL = {
  /** Share of a second's samples at full scale before the input counts as clipped. */
  clippedShare: 0.002,
  clippedValue: 0.985,
  loudestFallDbPerSecond: 1,
  /** Sounds this far above the room are played on purpose; a fan or a road isn't. */
  overRoomDb: 5,
  quietDb: -62,
  riseHops: 8,
  roomRiseDbPerSecond: 3,
  silenceDb: -120,
  /** A new strum or note is at least this much louder than what still rings. */
  strikeRiseDb: 5,
  /** Sounds this far below the last ones played are the room: a voice next door, a chair. */
  underLoudestDb: 30,
} as const;

export const PITCH = {
  /** The first peak this close to the highest is the period, so an overtone isn't taken for it. */
  firstPeakShare: 0.9,
  hopsPerReading: 2,
  maxHz: 4300,
  minClarity: 0.8,
  minHz: 26,
} as const;

/** Counted in pitch readings, about 23 ms apart. */
export const NOTE = {
  gapReadings: 3,
  loudnessShare: 0.4,
  otherReadings: 12,
  rightReadings: 6,
  rightWithin: 0.5,
  steadyWithin: 0.6,
} as const;

export const ONSET = {
  bands: 32,
  highestHz: 10_000,
  lag: 2,
  loudness: 100,
  lowestHz: 80,
  meanFrames: 24,
  minGapSeconds: 0.06,
  overMean: 0.5,
  threshold: 0.25,
} as const;

/** The spectrum the note weights were trained on, in thirds of a semitone. */
export const SPECTRUM = {
  binsPerSemitone: 3,
  contrastRadius: 18,
  highestMidi: 115,
  highestNote: 88,
  lowestMidi: 36,
  lowestNote: 40,
} as const;

export const CHORD = {
  decideSeconds: 0.45,
  firstReadingSeconds: 0.38,
  hopsPerReading: 4,
  minSounding: 2,
  missingBelow: 0.07,
  otherAbove: 0.85,
  shortestSeconds: 0.25,
  /** The pick's own noise comes first. */
  skipSeconds: 0.05,
  soundingAbove: 0.5,
  /** Strings of one slow strum start this close together. */
  strumGapSeconds: 0.18,
} as const;

export const TUNER = { inTuneCents: 8 } as const;
