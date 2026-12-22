package com.zoonk.android.feature.activities.listening

data class ChordCheck(
    /** Notes that sound and don't belong, strongest first. */
    val foreign: List<Int>,
    val isRight: Boolean,
    /** Notes asked for that don't sound. */
    val missing: List<Int>,
    val sounding: List<Int>,
)

/**
 * Checks the 12 notes' chances of sounding against the ones asked for. In time there's no second strum to fix a doubt, so
 * one note may go unheard when nothing foreign sounds.
 */
internal fun checkChord(
    asked: ListenTarget.Chord,
    notes: DoubleArray,
): ChordCheck {
    val foreign =
        notes.indices
            .filter { it !in asked.pitchClasses && notes[it] > ChordLimit.OTHER_ABOVE }
            .sortedByDescending { notes[it] }
    val missing = asked.pitchClasses.filter { notes[it] < ChordLimit.MISSING_BELOW }
    val sounding = notes.indices.filter { notes[it] > ChordLimit.SOUNDING_ABOVE }

    val isHeard =
        if (asked.inTime) {
            missing.size <= 1 && sounding.count { it in asked.pitchClasses } >= ChordLimit.MIN_SOUNDING
        } else {
            missing.isEmpty()
        }

    return ChordCheck(foreign, isRight = isHeard && foreign.isEmpty(), missing, sounding)
}
