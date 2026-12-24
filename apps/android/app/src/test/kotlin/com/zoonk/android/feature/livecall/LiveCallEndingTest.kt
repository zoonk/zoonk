package com.zoonk.android.feature.livecall

import com.zoonk.android.feature.livecall.CallEndingCommand.HangUp
import com.zoonk.api.models.LiveCallWrapUp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The same timelines and numbers as main's `live-call-ending.test.ts` and Apple's. */
class LiveCallEndingTest {
    private data class Played(
        val log: List<Pair<Long, CallEndingCommand>>,
        val state: LiveCallEnding,
    ) {
        private fun sent(cue: CallEndingCommand) = log.filter { it.second == cue }.map { it.first }

        val checkIns = sent(CallEndingCommand.CheckIn)
        val goodbyes = sent(CallEndingCommand.SayGoodbye)
        val openings = sent(CallEndingCommand.Open)
        val lastReplyAt = sent(CallEndingCommand.LastReply).firstOrNull()
        val stoppedListeningAt = sent(CallEndingCommand.StopListening).firstOrNull()
        val hangUp = log.firstOrNull { it.second is HangUp }
    }

    /** The character's turn: it starts thinking half a second before it speaks from [from] to [to]. */
    private fun characterSays(
        from: Long,
        to: Long,
    ) = listOf(CallEndingEvent.TurnStarted(from - 500)) +
        (from until to step 300).map { CallEndingEvent.CharacterSpoke(it) } +
        CallEndingEvent.TurnEnded(to)

    /** Microphone samples every 100 ms, still "speaking" for the hangover. */
    private fun noise(
        from: Long,
        to: Long,
    ) = (from until to + HANGOVER step 100).map { CallEndingEvent.Speech(it, speaking = true) } +
        CallEndingEvent.Speech(to + HANGOVER, speaking = false)

    /** The learner's words come back 1.3 s after they stop, inside the character's next turn. */
    private fun learnerSays(
        from: Long,
        to: Long,
    ) = noise(from, to) + CallEndingEvent.LearnerHeard(to + 1300)

    private fun learnerTypes(
        from: Long,
        to: Long,
    ) = (from until to step 500).map { CallEndingEvent.Typing(it) }

    /** The note reaches the model with what the learner says or sends next. */
    private fun carriesNote(event: CallEndingEvent) = event is CallEndingEvent.Sent || (event is CallEndingEvent.Speech && event.speaking)

    private fun play(
        events: List<CallEndingEvent>,
        talkSeconds: Long,
        until: Long,
        seconds: Long = 165,
        wrapUp: LiveCallWrapUp = EXAM,
    ): Played {
        val start =
            LiveCallEnding.start(
                at = 0,
                talkEndsAt = talkSeconds * 1000,
                hardStopAt = seconds * 1000,
                timing = SCRIPT.timing,
                wrapUp = wrapUp,
            )
        val ticks = (TICK..until step TICK).map { CallEndingEvent.Tick(it) }
        val timeline = (events.filter { it.at <= until } + ticks).sortedBy { it.at }
        val log = start.commands.map { 0L to it }.toMutableList()
        var noted = false
        val state =
            timeline.fold(start.state) { before, event ->
                val carries = !noted && log.any { it.second == CallEndingCommand.LastReply } && carriesNote(event)
                val state = if (carries) before.step(CallEndingEvent.LastReplyNext(event.at)).state else before
                noted = noted || carries
                val step = state.step(event)
                log += step.commands.map { event.at to it }
                step.state
            }
        return Played(log, state)
    }

    private val greeting = characterSays(1000, 3000)

    /** Rounds from the greeting's end: 3 s to think, the answer, then the character for 5 s. */
    private fun rounds(
        count: Int,
        roundMs: Long,
    ) = (0 until count).flatMap { round ->
        val from = 3000 + round * roundMs
        learnerSays(from + 3000, from + roundMs - 7000) + characterSays(from + roundMs - 5000, from + roundMs)
    }

    @Test
    fun aOneMinuteCallsLearnerWhoFinishesAt45SecondsIsAnsweredWithAGoodbye() {
        val events = greeting + learnerSays(25_000, 45_000) + characterSays(46_500, 51_000)
        val played = play(events, talkSeconds = 60, until = 60_000, wrapUp = LiveCallWrapUp(goodbyeMs = 8000, roundMs = 7000))

        assertTrue(played.goodbyes.isEmpty())
        assertEquals(54_000L to HangUp(EndingReason.Time), played.hangUp)
    }

    @Test
    fun aTwoMinuteCallAsksNothingNewInItsLast30SecondsOrMoreWhenItsRoundsTakeLonger() {
        val slow = play(greeting + rounds(4, 24_000), talkSeconds = 120, until = 130_000, wrapUp = SCRIPT.wrapUp)
        val quick = play(greeting + rounds(10, 10_000), talkSeconds = 120, until = 130_000, wrapUp = SCRIPT.wrapUp)

        // 120 s, less one of the call's rounds and 8 s for the goodbye.
        assertEquals(88_000L, slow.lastReplyAt)
        assertEquals(102_000L, slow.hangUp?.first)
        assertEquals(90_000L, quick.lastReplyAt)
        assertEquals(106_000L, quick.hangUp?.first)
    }

    @Test
    fun theQuestionAlreadyAskedStillGetsItsTime() {
        val played = play(greeting + characterSays(18_000, 22_000), talkSeconds = 45, until = 46_000, wrapUp = SCRIPT.wrapUp)

        assertEquals(15_000L, played.lastReplyAt)
        assertEquals(listOf(45_000L), played.goodbyes)
    }

    @Test
    fun aQuestionWhoseWordsCameBeforeTheNoteIsntTheGoodbye() {
        val events = greeting + characterSays(18_000, 22_000) + CallEndingEvent.LastReplyNext(21_950)

        assertNull(play(events, talkSeconds = 45, until = 44_000, wrapUp = SCRIPT.wrapUp).hangUp)
    }

    @Test
    fun anAnswerAlreadyGivenGetsItsReplyAndTheNextOneIsTheLast() {
        val events = greeting + learnerSays(6000, 13_800) + characterSays(15_300, 20_000)
        val played = play(events, talkSeconds = 45, until = 30_000, wrapUp = SCRIPT.wrapUp)

        // Due at 15 s, between the learner's last word and the character's first.
        assertEquals(15_300L, played.lastReplyAt)
        assertFalse(played.state.sayingGoodbye)
    }

    @Test
    fun aReplyTypedWithoutEndStillGetsAGoodbye() {
        val played = play(greeting + learnerTypes(7000, 53_000), seconds = 55, talkSeconds = 10, until = 45_000)

        assertEquals(listOf(39_000L), played.goodbyes)
    }

    @Test
    fun anAnswerWithNoEndIsStoppedInTimeToSayGoodbye() {
        val events = greeting + learnerSays(9000, 39_000) + characterSays(42_000, 47_000)
        val played = play(events, seconds = 55, talkSeconds = 10, until = 55_000)

        assertEquals(39_000L, played.stoppedListeningAt)
        assertEquals(50_000L to HangUp(EndingReason.Time), played.hangUp)
    }

    @Test
    fun aLearnerWhoIsTalkingFinishesAndTheirAnswerIsTheGoodbye() {
        val played = play(greeting + learnerSays(8000, 16_000) + characterSays(17_500, 19_000), talkSeconds = 10, until = 25_000)

        assertTrue(played.goodbyes.isEmpty())
        assertEquals(22_000L to HangUp(EndingReason.Time), played.hangUp)
    }

    @Test
    fun theCharacterFinishesThenTheLearnerGetsEightSecondsToAnswer() {
        val played = play(greeting + characterSays(9000, 12_000), talkSeconds = 10, until = 21_000)

        assertEquals(listOf(20_000L), played.goodbyes)
    }

    @Test
    fun theCallWaitsForAReplyBeingTypedWhoseAnswerIsTheGoodbye() {
        val typed = greeting + learnerTypes(9000, 12_000) + CallEndingEvent.Sent(12_500)

        val answered = play(typed + characterSays(13_500, 15_000), talkSeconds = 10, until = 20_000)

        assertTrue(answered.goodbyes.isEmpty())
        assertEquals(18_000L, answered.hangUp?.first)
        assertEquals("Unanswered", listOf(20_500L), play(typed, talkSeconds = 10, until = 21_000).goodbyes)
    }

    @Test
    fun aNoisyRoomThatNeverBecomesWordsDoesntHoldTheGoodbye() {
        assertEquals(listOf(26_000L), play(greeting + noise(4000, 60_000), talkSeconds = 10, until = 27_000).goodbyes)
    }

    @Test
    fun aGoodbyeNothingFollowsGoesOnceMoreAndNeverAThirdTime() {
        assertEquals(listOf(20_000L, 28_000L), play(greeting, talkSeconds = 20, until = 60_000).goodbyes)
    }

    @Test
    fun theAnswerToALearnerWhoSpokeOverTheGoodbyeIsTheGoodbye() {
        val played = play(greeting + learnerSays(12_000, 13_000) + characterSays(15_000, 17_000), talkSeconds = 11, until = 30_000)

        assertEquals(listOf(11_000L), played.goodbyes)
        assertEquals(20_000L to HangUp(EndingReason.Time), played.hangUp)
    }

    /** The goodbye goes at 11 s, 8 s after the greeting. */
    private val goodbye = characterSays(12_000, 14_000)

    @Test
    fun theCallHangsUpThreeSecondsAfterTheGoodbye() {
        assertEquals(17_000L to HangUp(EndingReason.Time), play(greeting + goodbye, talkSeconds = 5, until = 30_000).hangUp)
    }

    @Test
    fun theCallStaysWhileTheLearnerKeepsTalkingOrTypingAfterTheGoodbye() {
        val played =
            play(greeting + goodbye + learnerSays(14_500, 18_000) + learnerTypes(20_500, 27_000), talkSeconds = 5, until = 40_000)

        assertEquals("The last keystroke came at 26.5 s", 29_500L, played.hangUp?.first)
    }

    @Test
    fun theCharacterFinishesAnsweringALearnerWhoAnsweredTheGoodbye() {
        val played =
            play(greeting + goodbye + learnerSays(14_500, 15_000) + characterSays(17_000, 21_000), talkSeconds = 5, until = 40_000)

        assertEquals(24_000L, played.hangUp?.first)
    }

    @Test
    fun aLearnerFinishesALongAnswerToTheGoodbye() {
        val played =
            play(greeting + goodbye + learnerSays(14_500, 27_000) + characterSays(28_500, 30_000), talkSeconds = 5, until = 40_000)

        assertEquals(33_000L, played.hangUp?.first)
    }

    @Test
    fun aNoisyRoomHoldsTheCallOnlySixteenSecondsAfterTheLastWords() {
        val played = play(greeting + goodbye + noise(14_100, 70_000), talkSeconds = 5, until = 60_000)

        assertEquals("The goodbye's last words came at 13.8 s", 29_800L to HangUp(EndingReason.Time), played.hangUp)
    }

    @Test
    fun theHardStopHangsUpWhateverIsHappening() {
        val played = play(greeting + learnerSays(9000, 70_000), seconds = 55, talkSeconds = 10, until = 70_000)

        assertEquals(55_000L to HangUp(null), played.hangUp)
    }

    private val exchange = greeting + learnerSays(4000, 7000) + characterSays(8500, 10_000)

    @Test
    fun everyGoalMetIsAnsweredWithAGoodbye() {
        val met = CallEndingEvent.Checked(11_500, goodbye = false, snapshotAt = 10_000, allMet = true)
        val played =
            play(exchange + met + learnerSays(13_000, 15_000) + characterSays(16_500, 18_000), talkSeconds = 120, until = 24_000)

        assertTrue(played.goodbyes.isEmpty())
        assertEquals(21_000L to HangUp(EndingReason.Done), played.hangUp)
    }

    @Test
    fun aMutualGoodbyeHangsUpWithoutACue() {
        val both = CallEndingEvent.Checked(13_000, goodbye = true, snapshotAt = 10_000)
        val played = play(exchange + both, talkSeconds = 120, until = 20_000)

        assertTrue(played.goodbyes.isEmpty())
        assertEquals(13_000L to HangUp(EndingReason.Goodbye), played.hangUp)
    }

    @Test
    fun aMutualGoodbyeIsDroppedOnceTheLearnerSpokeAfterItsTranscript() {
        val stale = CallEndingEvent.Checked(13_000, goodbye = true, snapshotAt = 10_000)

        assertNull(play(exchange + learnerSays(12_000, 12_500) + stale, talkSeconds = 120, until = 20_000).hangUp)
    }

    @Test
    fun aMutualGoodbyeAfterTheTalkTimeSkipsTheCue() {
        val both = CallEndingEvent.Checked(13_000, goodbye = true, snapshotAt = 10_000)
        val played = play(exchange + both, talkSeconds = 11, until = 25_000)

        assertTrue(played.goodbyes.isEmpty())
        assertEquals(13_000L to HangUp(EndingReason.Time), played.hangUp)
    }

    private fun quietPlay(
        events: List<CallEndingEvent>,
        until: Long,
    ) = play(greeting + events, talkSeconds = 120, until = until)

    @Test
    fun aQuietLearnerIsToldToTakeTheirTimeCheckedOnOnceThenToldGoodbye() {
        val played = quietPlay(characterSays(29_000, 30_500), until = 60_000)

        assertFalse(played.state.quietHint(14_900))
        assertTrue(played.state.quietHint(15_000))
        assertEquals(listOf(0L), played.openings)
        assertEquals(listOf(28_000L), played.checkIns)
        assertEquals(listOf(53_000L), played.goodbyes)
    }

    @Test
    fun aQuietLearnerIsntCheckedOnOnceTheCallIsEnding() {
        assertTrue(play(greeting, talkSeconds = 20, until = 40_000).checkIns.isEmpty())
    }

    @Test
    fun aLearnerIsntCheckedOnWhileTheCharacterTakesLongToAnswer() {
        val slow =
            learnerSays(4000, 6000) +
                listOf(CallEndingEvent.TurnStarted(7200), CallEndingEvent.CharacterSpoke(40_000), CallEndingEvent.TurnEnded(41_000))

        assertTrue(quietPlay(slow, until = 60_000).checkIns.isEmpty())
    }

    @Test
    fun aCoughOrAKeystrokeStartsTheQuietAgain() {
        assertEquals("The microphone goes quiet at 21.2 s", listOf(46_250L), quietPlay(noise(20_000, 20_200), until = 60_000).checkIns)
        assertEquals(listOf(45_000L), quietPlay(listOf(CallEndingEvent.Typing(20_000)), until = 60_000).checkIns)
    }

    @Test
    fun answeringACheckInEarnsAnotherOfItsOwn() {
        val played =
            quietPlay(characterSays(29_000, 30_500) + learnerSays(33_000, 34_000) + characterSays(35_500, 37_000), until = 70_000)

        assertEquals(listOf(28_000L, 62_000L), played.checkIns)
    }

    private companion object {
        const val TICK = 250L
        const val HANGOVER = 1000L

        /** An exam's part keeps its whole time. */
        val EXAM = LiveCallWrapUp(goodbyeMs = 8000, roundMs = null)
    }
}
