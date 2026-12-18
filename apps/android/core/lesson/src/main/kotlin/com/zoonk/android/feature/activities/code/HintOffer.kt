package com.zoonk.android.feature.activities.code

import kotlin.time.Duration.Companion.seconds

/**
 * Main's `HINT_OFFER`: a learner who has finished [RUNS] runs without progress, or spent [WAIT] on the screen without any,
 * sees the Hint button's dot. Main's `run-progress.ts` holds the same numbers, which the test reads.
 */
internal object HintOffer {
    const val RUNS = 2
    val WAIT = 90.seconds
}

/**
 * Main's `RunProgress`: whether the last finished run stopped on an error, the expected rows it printed right, and how many
 * runs in a row made no progress.
 */
internal data class RunProgress(
    val error: Boolean = false,
    val matches: Set<Int> = emptySet(),
    val stalled: Int = 0,
)

/** Main's `nextProgress`: a run makes progress when it fixes the last one's error or prints a row right that it didn't. */
internal fun RunProgress.next(
    error: Boolean,
    matches: Set<Int>,
): RunProgress {
    val improved = (!error && this.error) || matches.any { it !in this.matches }
    return RunProgress(error, matches, if (improved) 0 else stalled + 1)
}
