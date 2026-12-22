package com.zoonk.android.feature.livecall

/**
 * How long the learner has spoken, from their own microphone, as main's `spoken-time.ts`. A stretch of
 * sound counts once words come back for it, within seconds, so a noisy room adds nothing.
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
            voiced && from == null -> copy(from = at, heardMs = if (at - until > WORDS_COME_WITHIN_MS) 0 else heardMs, until = at)
            voiced -> copy(until = at)
            speaking || from == null -> this
            else -> copy(from = null, heardMs = heardMs + until - from)
        }

    fun wordsCameBack(): SpokenTime {
        val current = from?.let { until - it } ?: 0
        return copy(spokenMs = spokenMs + heardMs + current, from = from?.let { until }, heardMs = 0)
    }

    private companion object {
        const val WORDS_COME_WITHIN_MS = 5000L
    }
}
