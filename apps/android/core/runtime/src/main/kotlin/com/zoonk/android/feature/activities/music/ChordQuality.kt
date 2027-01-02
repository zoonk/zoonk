package com.zoonk.android.feature.activities.music

/** In core's order (`CHORD_QUALITIES`), which decides the name a set of notes gets first; each with its tones' semitones above the root. */
enum class ChordQuality(
    val semitones: List<Int>,
) {
    Augmented(listOf(4, 8)),
    Diminished(listOf(3, 6)),
    Dominant7(listOf(4, 7, 10)),
    Major(listOf(4, 7)),
    Major7(listOf(4, 7, 11)),
    Minor(listOf(3, 7)),
    Minor7(listOf(3, 7, 10)),
}
