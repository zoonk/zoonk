package com.zoonk.android.data

import com.zoonk.api.models.OnboardingFirstLesson
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.UUID

class GenerationFirstLessonTest {
    private fun lesson(
        id: UUID,
        status: OnboardingFirstLesson.Status,
    ) = OnboardingFirstLesson(id = id, line = null, minutes = 3, picture = null, status = status, title = "Dawn")

    @Test fun stoppedReadOutranksReplayedWritingAndRecoveryCanBecomeReady() {
        val id = UUID.randomUUID()
        val live = GenerationFirstLesson(id.toString(), "Dawn")
        val stopped = lesson(id, OnboardingFirstLesson.Status.STOPPED)
        assertEquals(true, live.withRead(stopped)?.stopped)
        assertEquals(false, live.withRead(stopped)?.ready)
        val ready = stopped.copy(status = OnboardingFirstLesson.Status.READY)
        assertEquals(true, live.withRead(ready)?.ready)
        assertEquals(false, live.withRead(ready)?.stopped)
    }

    @Test fun readinessFromEitherSourceOutranksStoppedAndANewerReadRecoversWriting() {
        val id = UUID.randomUUID()
        val live = GenerationFirstLesson(id.toString(), "Dawn")
        val stopped = lesson(id, OnboardingFirstLesson.Status.STOPPED)
        assertEquals(true, live.copy(ready = true).withRead(stopped)?.ready)
        assertEquals(false, live.copy(ready = true).withRead(stopped)?.stopped)
        assertEquals(true, live.copy(done = true).withRead(stopped)?.done)
        val writing = stopped.copy(status = OnboardingFirstLesson.Status.WRITING)
        assertEquals(false, live.withRead(stopped).withRead(writing)?.stopped)
    }

    @Test fun aNewRunResetsThePreviousRunsStoppedRead() {
        val id = UUID.randomUUID()
        val live = GenerationFirstLesson(id.toString(), "Dawn")
        val read = lesson(id, OnboardingFirstLesson.Status.STOPPED)
        assertEquals(true, live.withRead(read, "old", "old")?.stopped)
        assertEquals(false, live.withRead(read, "old", "new")?.stopped)
        assertEquals(true, live.withRead(read, "new", "new")?.stopped)
    }

    @Test fun onlyTheGoalsOpeningIsOfferedAndTheRunsReadinessCountsOnlyForIt() {
        val beginner = GenerationFirstLesson(UUID.randomUUID().toString(), "Hello and thank you", ready = true)
        // A higher level since the run began left the goal no opening: the run's beginner lesson isn't lesson 1.
        assertEquals(null, beginner.withRead(null))
        // Or another one: that one is lesson 1, ready only when the read says so.
        val other = UUID.randomUUID()
        val shown = beginner.withRead(lesson(other, OnboardingFirstLesson.Status.WRITING))
        assertEquals(other.toString(), shown?.id)
        assertEquals(false, shown?.ready)
    }
}
