package com.zoonk.android.feature.activities.listening

data class ChordCheck(
    /** Notes that sound and don't belong, strongest first. */
    val foreign: List<Int>,
    /** Notes asked for that don't sound. */
    val missing: List<Int>,
    val sounding: List<Int>,
) {
    val isRight: Boolean get() = missing.isEmpty() && foreign.isEmpty()
}

/** Checks the 12 notes' chances of sounding against the ones asked for. */
internal fun checkChord(
    asked: List<Int>,
    notes: DoubleArray,
): ChordCheck =
    ChordCheck(
        foreign =
            notes.indices
                .filter { it !in asked && notes[it] > ChordLimit.OTHER_ABOVE }
                .sortedByDescending { notes[it] },
        missing = asked.filter { notes[it] < ChordLimit.MISSING_BELOW },
        sounding = notes.indices.filter { notes[it] > ChordLimit.SOUNDING_ABOVE },
    )
