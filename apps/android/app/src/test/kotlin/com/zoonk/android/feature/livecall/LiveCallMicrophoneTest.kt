package com.zoonk.android.feature.livecall

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** What the learner's microphone measures, with the numbers of main's `spoken-time.test.ts` and `live-call-report.test.ts`. */
class LiveCallMicrophoneTest {
    private fun SpokenTime.speech(
        from: Long,
        to: Long,
    ) = hearing(from, speaking = true, voiced = true)
        .hearing(to, speaking = true, voiced = true)
        .hearing(to + 1000, speaking = false, voiced = false)

    @Test
    fun eachStretchOfSpeechCountsOnceItsWordsComeBack() {
        val first = SpokenTime().speech(1000, 3000).wordsCameBack()
        val second = first.speech(8000, 9500).wordsCameBack()

        assertEquals(listOf(2000L, 3500L), listOf(first.spokenMs, second.spokenMs))
    }

    @Test
    fun aRoomThatOnlyMadeNoiseCountsNothing() {
        assertEquals(0L, SpokenTime().speech(1000, 60_000).spokenMs)
    }

    @Test
    fun aNoiseNoWordsCameBackForIsDroppedBeforeTheNextWords() {
        assertEquals(
            2000L,
            SpokenTime()
                .speech(1000, 30_000)
                .speech(36_000, 38_000)
                .wordsCameBack()
                .spokenMs,
        )
    }

    private fun gaps(events: ReplyGaps.() -> Unit) =
        ReplyGaps().apply(events).event(CallEnd.Time, "practice", learnerTurns = 0, talkSeconds = 0, durationSeconds = 0)

    /** The microphone hears the learner every 100 ms for 2 s, until [stoppedAt]. */
    private fun ReplyGaps.turn(stoppedAt: Long) = (stoppedAt - 2000..stoppedAt step 100).forEach(::learnerSpoke)

    @Test
    fun aReplyIsMeasuredFromTheLearnerGoingQuietToTheCharactersNextWords() {
        val call =
            gaps {
                turn(5000)
                characterSaid(6400)
                characterSaid(6800)
                turn(12_000)
                characterSaid(16_000)
            }

        assertEquals(4000L, call.replyGapMaxMs)
        assertEquals(2700L, call.replyGapMedianMs)
        assertEquals(1, call.slowReplies)
        assertEquals(0, call.unansweredTurns)
    }

    @Test
    fun aReplyTheAppCuedIsLeftOutAndTurnsNothingAnsweredCount() {
        val call =
            gaps {
                turn(5000)
                cueSent()
                characterSaid(6000)
                turn(12_000)
                turn(20_000)
            }

        assertNull(call.replyGapMaxMs)
        assertEquals(2, call.unansweredTurns)
    }

    @Test
    fun wordsSaidOverTheLearnerArentTheirAnswerAndAShortPauseStaysOneTurn() {
        val over =
            gaps {
                turn(2000)
                characterSaid(2100)
                characterSaid(2900)
            }
        val paused =
            gaps {
                turn(5000)
                turn(7000)
                characterSaid(8500)
            }

        assertEquals(listOf(900L, 1500L), listOf(over.replyGapMaxMs, paused.replyGapMaxMs))
        assertEquals(listOf(0, 0), listOf(over.unansweredTurns, paused.unansweredTurns))
    }
}
