package com.zoonk.android.feature.livecall

/**
 * How long the learner has spoken, from their own microphone, as main's `spoken-time.ts`. A stretch of
 * sound counts once words come back for it, so a noisy room adds nothing on its own.
 */
data class SpokenTime(
    val spokenMs: Long = 0,
    private val from: Long? = null,
    private val heardMs: Long = 0,
    private val until: Long = 0,
) {
    /** One microphone sample: [voiced] heard a voice, and [speaking] also holds the pauses between words. */
    fun hearing(
        at: Long,
        speaking: Boolean,
        voiced: Boolean,
    ): SpokenTime =
        when {
            voiced -> copy(from = from ?: at, until = at)
            speaking || from == null -> this
            else -> copy(from = null, heardMs = heardMs + until - from)
        }

    fun wordsCameBack(): SpokenTime {
        val current = from?.let { until - it } ?: 0
        return copy(spokenMs = spokenMs + heardMs + current, from = from?.let { until }, heardMs = 0)
    }
}
