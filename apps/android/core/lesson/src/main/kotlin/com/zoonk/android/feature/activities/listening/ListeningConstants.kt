package com.zoonk.android.feature.activities.listening

// The values and their reasons come from packages/player/src/listening/listening-constants.ts, which every port matches.

internal const val SEMITONES = 12
internal const val A4_MIDI = 69
internal const val A4_HZ = 440.0
internal const val CENTS = 100

/** In samples. */
internal object Frame {
    const val HISTORY = 65_536
    const val HOP = 512
    const val ONSET_WINDOW = 2048
    const val PITCH_WINDOW = 4096
    const val SPECTRUM_WINDOW = 16_384
}

internal object Level {
    const val CLIPPED_SHARE = 0.002
    const val CLIPPED_VALUE = 0.985
    const val LOUDEST_FALL_DB_PER_SECOND = 1.0
    const val OVER_ROOM_DB = 5.0
    const val QUIET_DB = -62.0
    const val RISE_HOPS = 8
    const val ROOM_RISE_DB_PER_SECOND = 3.0
    const val SILENCE_DB = -120.0
    const val STRIKE_RISE_DB = 5.0
    const val UNDER_LOUDEST_DB = 30.0
}

internal object PitchLimit {
    const val FIRST_PEAK_SHARE = 0.9
    const val HOPS_PER_READING = 2
    const val MAX_HZ = 4300.0
    const val MIN_CLARITY = 0.8
    const val MIN_HZ = 26.0
}

/** Counted in pitch readings, about 23 ms apart. */
internal object NoteLimit {
    const val GAP_READINGS = 3
    const val LOUDNESS_SHARE = 0.4
    const val OTHER_READINGS = 12
    const val RIGHT_READINGS = 6
    const val RIGHT_WITHIN = 0.5
    const val STEADY_WITHIN = 0.6
}

internal object Onset {
    const val BANDS = 32
    const val HIGHEST_HZ = 10_000.0
    const val LAG = 2
    const val LOUDNESS = 100
    const val LOWEST_HZ = 80.0
    const val MEAN_FRAMES = 24
    const val MIN_GAP_SECONDS = 0.06
    const val OVER_MEAN = 0.5
    const val THRESHOLD = 0.25
}

/** The spectrum the note weights were trained on. */
internal object Spectrum {
    const val BINS_PER_SEMITONE = 3
    const val CONTRAST_RADIUS = 18
    const val HIGHEST_MIDI = 115
    const val HIGHEST_NOTE = 88
    const val LOWEST_MIDI = 36
    const val LOWEST_NOTE = 40
}

internal object ChordLimit {
    const val DECIDE_SECONDS = 0.45
    const val FIRST_READING_SECONDS = 0.38
    const val HOPS_PER_READING = 4
    const val MIN_SOUNDING = 2
    const val MISSING_BELOW = 0.07
    const val OTHER_ABOVE = 0.85
    const val SHORTEST_SECONDS = 0.25
    const val SKIP_SECONDS = 0.05
    const val SOUNDING_ABOVE = 0.5
    const val STRUM_GAP_SECONDS = 0.18
}

internal const val IN_TUNE_CENTS = 8
