package com.zoonk.android.feature.mock.runner

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MockPaceTest {
    private fun read(
        minutes: Double,
        answered: Int,
        wasSpeedUp: Boolean = false,
    ) = readMockPace(
        answered = answered,
        answeredQuestions = answered,
        total = 45,
        essaySecondsSpent = emptyList(),
        questionSeconds = 200.0,
        essaySeconds = 0.0,
        elapsedSeconds = minutes * 60,
        leftSeconds = (150 - minutes) * 60,
        wasSpeedUp = wasSpeedUp,
    )

    private fun essay(
        elapsedMinutes: Double,
        spentSeconds: Double,
    ) = readMockPace(
        answered = 1,
        answeredQuestions = 0,
        total = 91,
        essaySecondsSpent = listOf(spentSeconds),
        questionSeconds = 180.0,
        essaySeconds = 3600.0,
        elapsedSeconds = elapsedMinutes * 60,
        leftSeconds = (330 - elapsedMinutes) * 60,
        wasSpeedUp = false,
    )

    @Test
    fun saysNothingBeforeTwoQuestionsTimeHasPassed() {
        assertNull(read(minutes = 6.0, answered = 0))
    }

    @Test
    fun isOnPaceWhileTheAnswersKeepUpWithTheClock() {
        val reading = read(minutes = 60.0, answered = 18)!!
        assertEquals(18f / 45, reading.mark, 0.0001f)
        assertFalse(reading.speedUp)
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
        val reading = read(minutes = 60.0, answered = 12)!!
        assertEquals(18f / 45, reading.mark, 0.0001f)
        assertTrue(reading.speedUp)
    }

    @Test
    fun warnsInTheLastMinutesEvenWhenFewerThanTwoQuestionsBehind() {
        assertTrue(read(minutes = 149.0, answered = 44)!!.speedUp)
    }

    @Test
    fun creditsAnEssayByTheTimeSpentOnItUpToItsShare() {
        assertFalse(essay(elapsedMinutes = 30.0, spentSeconds = 1800.0)!!.speedUp)
        assertTrue(essay(elapsedMinutes = 30.0, spentSeconds = 1.0)!!.speedUp)
        assertTrue(essay(elapsedMinutes = 90.0, spentSeconds = 5400.0)!!.speedUp)
    }

    @Test
    fun saysNothingOnceEveryQuestionIsAnswered() {
        assertNull(read(minutes = 100.0, answered = 45))
    }
}
