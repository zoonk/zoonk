package com.zoonk.android.feature.livecall

import com.zoonk.api.models.LiveCallTiming

/** Why the call started ending; the first reason wins. [Goodbye]: both already said goodbye, so no cue goes out. */
enum class EndingReason { Time, Done, Goodbye, Quiet }

/** What the call's ending hears, in milliseconds on one clock. */
sealed interface CallEndingEvent {
    val at: Long

    /** The character's turn: thinking, then speaking, until it finished what it had to say. */
    data class TurnStarted(
        override val at: Long,
    ) : CallEndingEvent

    data class TurnEnded(
        override val at: Long,
    ) : CallEndingEvent

    data class CharacterSpoke(
        override val at: Long,
    ) : CallEndingEvent

    /** The learner's own words came back as a transcript: they spoke, a moment before. */
    data class LearnerHeard(
        override val at: Long,
    ) : CallEndingEvent

    /** A microphone sample: [speaking] already holds the pauses between words. */
    data class Speech(
        override val at: Long,
        val speaking: Boolean,
    ) : CallEndingEvent

    data class Typing(
        override val at: Long,
    ) : CallEndingEvent

    data class Sent(
        override val at: Long,
    ) : CallEndingEvent

    /** A transcript check's answer for the transcript as it was at [snapshotAt]. */
    data class Checked(
        override val at: Long,
        val goodbye: Boolean,
        val snapshotAt: Long,
        val allMet: Boolean = false,
    ) : CallEndingEvent

    data class Tick(
        override val at: Long,
    ) : CallEndingEvent
}

sealed interface CallEndingCommand {
    data object Open : CallEndingCommand

    data object CheckIn : CallEndingCommand

    data object SayGoodbye : CallEndingCommand

    /** [reason] is null at the hard stop. */
    data class HangUp(
        val reason: EndingReason?,
    ) : CallEndingCommand
}

data class CallEndingStep(
    val state: LiveCallEnding,
    val commands: List<CallEndingCommand>,
)

/** [answered]: the learner spoke after it went out, so the character's next words may be for them. */
data class GoodbyeCue(
    val sentAt: Long,
    val tries: Int,
    val answered: Boolean = false,
)

/**
 * How a live call ends, as one pure function of the clock and what happened, the same rules and test
 * timelines as main's `live-call-ending.ts` and Apple's. Google lets only the app end a call, and every
 * text it's sent is answered aloud, so the app decides when the character says goodbye and when it hangs up.
 */
@ConsistentCopyVisibility
data class LiveCallEnding private constructor(
    private val timing: LiveCallTiming,
    private val talkEndsAt: Long,
    private val hardStopAt: Long,
    private val activityAt: Long,
    private val quietFrom: Long,
    private val turnEndedAt: Long,
    /** The last words either side said, heard or typed. */
    private val wordsAt: Long,
    /** The character's turn is on: thinking or speaking. The opening goes out first, so the first turn is its own. */
    private val inTurn: Boolean = true,
    private val armedAt: Long? = null,
    private val checkedIn: Boolean = false,
    private val goodbye: GoodbyeCue? = null,
    private val learnerAt: Long? = null,
    private val typingAt: Long? = null,
    val characterSpeaking: Boolean = false,
    val ended: Boolean = false,
    val greeted: Boolean = false,
    val learnerSpeaking: Boolean = false,
    val reason: EndingReason? = null,
    val saidGoodbye: Boolean = false,
    val spokeOutLoud: Boolean = false,
) {
    fun quietHint(at: Long) = quietFor(at) >= timing.quietHintMs

    /** A cue sent over anyone's words gets lost in the answer to them, so it waits for the floor. */
    fun canSendCue(at: Long): Boolean {
        val typing = typingAt != null && at - typingAt < timing.characterQuietMs
        return !inTurn && !typing && !isLearnerSpeaking(at)
    }

    fun step(event: CallEndingEvent): CallEndingStep {
        if (ended) return CallEndingStep(this, emptyList())
        return reduce(event).evaluate(event.at)
    }

    /** A noisy room sounds like speech that never ends, so once the call is ending it can't hold it. */
    private fun isOnlyNoise(at: Long) = armedAt != null && at - maxOf(armedAt, wordsAt) >= 2 * timing.answerWaitMs

    private fun isLearnerSpeaking(at: Long) = learnerSpeaking && !isOnlyNoise(at)

    /**
     * The learner gets to answer the character's last words, and to be answered. The check of that
     * exchange gets a moment too: when both just said goodbye, the cue would make it twice.
     */
    private fun hadLastWord(at: Long): Boolean {
        if (reason == EndingReason.Quiet || isOnlyNoise(at)) return true
        val answeredSince = armedAt != null && learnerAt != null && learnerAt >= armedAt && turnEndedAt > learnerAt
        val wait = if (answeredSince) timing.goodbyeQuietMs else timing.answerWaitMs
        return at - maxOf(turnEndedAt, learnerAt ?: turnEndedAt) >= wait
    }

    private fun arm(
        armed: EndingReason,
        at: Long,
    ) = if (reason != null) this else copy(armedAt = at, reason = armed, saidGoodbye = armed == EndingReason.Goodbye)

    private fun quietFor(at: Long) = if (learnerSpeaking || inTurn) 0 else at - quietFrom

    private fun evaluate(at: Long): CallEndingStep {
        if (at >= hardStopAt) return hangUp(null)
        val silence = (if (at >= talkEndsAt) arm(EndingReason.Time, at) else this).stepSilence(at)
        val goodbye = silence.state.stepGoodbye(at)
        val commands = silence.commands + goodbye.commands
        val next = goodbye.state
        if (!next.saidGoodbye || next.reason == null || !next.isGoodbyeOver(at)) return CallEndingStep(next, commands)
        val over = next.hangUp(next.reason)
        return over.copy(commands = commands + over.commands)
    }

    private fun stepSilence(at: Long): CallEndingStep {
        val quiet = quietFor(at)
        return when {
            reason != null -> CallEndingStep(this, emptyList())
            quiet >= timing.quietGoodbyeMs -> CallEndingStep(arm(EndingReason.Quiet, at), emptyList())
            quiet >= timing.checkInMs && !checkedIn -> CallEndingStep(copy(checkedIn = true), listOf(CallEndingCommand.CheckIn))
            else -> CallEndingStep(this, emptyList())
        }
    }

    private fun stepGoodbye(at: Long): CallEndingStep {
        if (reason == null || saidGoodbye || !isGoodbyeDue(at)) return CallEndingStep(this, emptyList())
        val cue = GoodbyeCue(sentAt = at, tries = (goodbye?.tries ?: 0) + 1)
        return CallEndingStep(copy(goodbye = cue), listOf(CallEndingCommand.SayGoodbye))
    }

    /**
     * Measured: a goodbye that met the learner's words was answered as part of them and never said, so
     * it goes once more, as does one nothing followed.
     */
    private fun isGoodbyeDue(at: Long): Boolean {
        if (!canSendCue(at)) return false
        if (goodbye == null) return hadLastWord(at)
        val unanswered = at - maxOf(goodbye.sentAt, activityAt) >= timing.goodbyeRetryMs
        val swallowed = goodbye.answered && turnEndedAt > goodbye.sentAt
        return goodbye.tries < GOODBYE_TRIES && (unanswered || swallowed)
    }

    /**
     * Words come back only once a sentence is over, so sound holds the call long enough for a long
     * answer to the goodbye, and a noisy room no longer than that.
     */
    private fun isGoodbyeOver(at: Long): Boolean {
        val quiet = at - activityAt >= timing.goodbyeQuietMs || at - wordsAt >= 2 * timing.answerWaitMs
        return quiet && !inTurn
    }

    private fun hangUp(reason: EndingReason?) = CallEndingStep(copy(ended = true), listOf(CallEndingCommand.HangUp(reason)))

    private fun reduce(event: CallEndingEvent): LiveCallEnding {
        val at = event.at
        return when (event) {
            is CallEndingEvent.TurnStarted -> copy(activityAt = at, inTurn = true)
            is CallEndingEvent.CharacterSpoke -> copy(activityAt = at, characterSpeaking = true, greeted = true, wordsAt = at)
            is CallEndingEvent.TurnEnded -> endTurn(at)
            is CallEndingEvent.Speech -> hearSpeech(at, event.speaking)
            is CallEndingEvent.LearnerHeard -> learnerActed(at).copy(spokeOutLoud = true, wordsAt = at)
            is CallEndingEvent.Typing -> learnerActed(at).copy(goodbye = goodbye, typingAt = at, wordsAt = at)
            is CallEndingEvent.Sent -> learnerActed(at).copy(typingAt = null, wordsAt = at)
            is CallEndingEvent.Checked -> check(event)
            is CallEndingEvent.Tick -> this
        }
    }

    private fun learnerActed(at: Long) =
        copy(
            activityAt = at,
            checkedIn = false,
            goodbye = goodbye?.copy(answered = true),
            learnerAt = at,
            quietFrom = maxOf(quietFrom, at),
        )

    private fun endTurn(at: Long): LiveCallEnding {
        val said = goodbye != null && characterSpeaking && (!goodbye.answered || goodbye.tries == GOODBYE_TRIES)
        return copy(
            activityAt = at,
            characterSpeaking = false,
            inTurn = false,
            // The character's answer to its own check-in doesn't restart the stretch it checks in on.
            quietFrom = if (checkedIn) quietFrom else at,
            saidGoodbye = saidGoodbye || said,
            turnEndedAt = at,
        )
    }

    private fun hearSpeech(
        at: Long,
        speaking: Boolean,
    ): LiveCallEnding {
        // Sound alone isn't an answer to the goodbye: only words are.
        if (speaking) return learnerActed(at).copy(goodbye = goodbye, learnerSpeaking = true, spokeOutLoud = true)
        // The microphone's quiet starts as its hangover ends, the same moment on every platform.
        return copy(learnerSpeaking = false, quietFrom = if (learnerSpeaking) maxOf(quietFrom, at) else quietFrom)
    }

    private fun check(event: CallEndingEvent.Checked): LiveCallEnding {
        val learnerMovedOn = learnerAt != null && learnerAt > event.snapshotAt
        val bothSaidGoodbye = event.goodbye && !learnerMovedOn
        return when {
            // Both already said goodbye before the cue went out: the cue would make the character say it again.
            reason != null -> if (bothSaidGoodbye && goodbye == null) copy(saidGoodbye = true) else this

            bothSaidGoodbye -> arm(EndingReason.Goodbye, event.at)

            event.allMet -> arm(EndingReason.Done, event.at)

            else -> this
        }
    }

    companion object {
        private const val GOODBYE_TRIES = 2

        fun start(
            at: Long,
            talkEndsAt: Long,
            hardStopAt: Long,
            timing: LiveCallTiming,
        ) = CallEndingStep(
            LiveCallEnding(
                timing = timing,
                talkEndsAt = talkEndsAt,
                hardStopAt = hardStopAt,
                activityAt = at,
                quietFrom = at,
                turnEndedAt = at,
                wordsAt = at,
            ),
            listOf(CallEndingCommand.Open),
        )
    }
}
