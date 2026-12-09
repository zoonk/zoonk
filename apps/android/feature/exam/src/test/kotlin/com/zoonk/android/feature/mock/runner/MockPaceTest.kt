package com.zoonk.android.feature.mock.runner

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MockPaceTest {
    private fun assertReading(
        mark: Float,
        speedUp: Boolean,
        reading: MockPaceReading?,
    ) {
        assertEquals(mark, reading!!.mark, 0.0001f)
        assertEquals(speedUp, reading.speedUp)
    }

    private fun read(
        minutes: Double,
        answered: Int,
        wasSpeedUp: Boolean = false,
    ) = readMockPace(
        counts = SectionCounts(answered = answered, blank = 45 - answered, blankEssays = 0, essays = 0, unsure = 0, total = 45),
        questionSeconds = 200.0,
        essaySeconds = 0.0,
        elapsedSeconds = minutes * 60,
        wasSpeedUp = wasSpeedUp,
    )

    @Test
    fun saysNothingBeforeTwoQuestionsTimeHasPassed() {
        assertNull(read(minutes = 6.0, answered = 0))
    }

    @Test
    fun isOnPaceWhileTheAnswersKeepUpWithTheClock() {
        assertReading(mark = 18f / 45, speedUp = false, read(minutes = 60.0, answered = 18))
        assertFalse(read(minutes = 60.0, answered = 17)!!.speedUp)
    }

    @Test
    fun asksToSpeedUpTwoQuestionsBehindAndHoldsItUntilWithinOne() {
        assertTrue(read(minutes = 60.0, answered = 16)!!.speedUp)
        assertFalse(read(minutes = 59.0, answered = 16)!!.speedUp)
        assertTrue(read(minutes = 59.0, answered = 16, wasSpeedUp = true)!!.speedUp)
        assertFalse(read(minutes = 60.0, answered = 17, wasSpeedUp = true)!!.speedUp)
    }

    @Test
    fun putsTheMarkWhereAnEvenPaceWouldBe() {
        assertReading(mark = 18f / 45, speedUp = true, read(minutes = 60.0, answered = 12))
    }

    @Test
    fun countsAnAnsweredEssayAsItsShareOfTheClock() {
        fun mixed(essayDone: Boolean) =
            readMockPace(
                counts =
                    SectionCounts(
                        answered = if (essayDone) 1 else 0,
                        blank = 90,
                        blankEssays = if (essayDone) 0 else 1,
                        essays = 1,
                        unsure = 0,
                        total = 91,
                    ),
                questionSeconds = 180.0,
                essaySeconds = 3600.0,
                elapsedSeconds = 3600.0,
                wasSpeedUp = false,
            )

        assertReading(mark = 1f / 91, speedUp = false, mixed(essayDone = true))
        assertTrue(mixed(essayDone = false)!!.speedUp)
    }

    @Test
    fun saysNothingOnceEveryQuestionIsAnswered() {
        assertNull(read(minutes = 100.0, answered = 45))
    }
}
