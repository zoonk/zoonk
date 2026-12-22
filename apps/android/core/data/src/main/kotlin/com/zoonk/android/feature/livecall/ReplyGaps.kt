package com.zoonk.android.feature.livecall

import com.zoonk.android.data.AnalyticsEvent
import kotlin.math.roundToLong

/** How a call ended, as the call-ended event names it. */
enum class CallEnd(
    val value: String,
) {
    Time("time"),
    Done("done"),
    Goodbye("goodbye"),
    Quiet("quiet"),
    LearnerEnded("learner_ended"),
    HardStop("hard_stop"),
    Dropped("dropped"),
    Failed("failed"),
    ;

    companion object {
        fun of(reason: EndingReason) =
            when (reason) {
                EndingReason.Time -> Time
                EndingReason.Done -> Done
                EndingReason.Goodbye -> Goodbye
                EndingReason.Quiet -> Quiet
            }
    }
}

/**
 * A proxy for how long the character took to answer, as main's `live-call-report.ts`: from the
 * learner's microphone last hearing them to the character's next words arriving. A pause shorter than
 * a slow reply is the learner thinking, so it stays one turn.
 */
class ReplyGaps {
    private var unansweredTurns = 0
    private val gaps = mutableListOf<Long>()

    /** When the microphone last heard the learner, until the character answers it. */
    private var voicedAt: Long? = null

    /** An app cue went out the character hasn't answered yet: its next words answer the cue. */
    private var cued = false

    fun learnerSpoke(now: Long) {
        if (voicedAt?.let { now - it > SLOW_REPLY_MS } == true) unansweredTurns += 1
        voicedAt = now
    }

    fun cueSent() {
        cued = true
    }

    /** Words said over the learner don't answer them, but they do answer a cue. */
    fun characterSaid(now: Long) {
        val gap = voicedAt?.let { now - it }
        if (gap != null && gap >= OVERLAP_MS) {
            if (!cued) gaps += gap
            voicedAt = null
        }
        cued = false
    }

    /** [learnerTurns] come from the transcript, so a typed call counts its replies. */
    fun event(
        end: CallEnd,
        kind: String,
        learnerTurns: Int,
        talkSeconds: Long,
        durationSeconds: Long,
    ): AnalyticsEvent.CallEnded {
        val sorted = gaps.sorted()
        val median = sorted.takeIf { it.isNotEmpty() }?.let { (it[(it.size - 1) / 2] + it[it.size / 2]) / 2.0 }
        return AnalyticsEvent.CallEnded(
            reason = end.value,
            conversationKind = kind,
            talkSeconds = talkSeconds,
            durationSeconds = durationSeconds,
            learnerTurns = learnerTurns,
            unansweredTurns = unansweredTurns + if (voicedAt != null) 1 else 0,
            replyGapMedianMs = median?.roundToLong(),
            replyGapMaxMs = sorted.lastOrNull(),
            slowReplies = gaps.count { it > SLOW_REPLY_MS },
        )
    }

    private companion object {
        const val SLOW_REPLY_MS = 3000L

        /** Words that come sooner were said over the learner. */
        const val OVERLAP_MS = 400L
    }
}
