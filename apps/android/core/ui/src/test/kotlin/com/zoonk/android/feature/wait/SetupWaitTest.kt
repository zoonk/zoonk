package com.zoonk.android.feature.wait

import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationFirstLesson
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitTier
import org.junit.Assert.assertEquals
import org.junit.Test

/** Main's `setup-wait.test.ts`, case for case: what a setup wait shows, in the web's order. */
class SetupWaitTest {
    private val stop = WaitStop(GenerationFailure.Generation, retry = null)
    private val lost = WaitStop(GenerationFailure.Connection, retry = null)
    private val writing = GenerationFirstLesson("lesson", "Dawn", minutes = 4)
    private val ready = writing.copy(ready = true)
    private val done = writing.copy(ready = true, done = true)
    private val stopped = writing.copy(stopped = true)

    private fun waitFor(
        firstLesson: GenerationFirstLesson? = null,
        planReady: Boolean = false,
        readingNotice: Boolean = false,
        stop: WaitStop? = null,
        planRevealed: Boolean = false,
        limit: Limit.Reached? = null,
    ) = setupWait(firstLesson, planReady, readingNotice, stop, planRevealed, limit)

    @Test
    fun waitsForLessonOneFirstSayingWhatItsBuildIsOn() {
        assertEquals(SetupWait.Lesson(SetupWait.LessonPhase.Preparing), waitFor())
        assertEquals(SetupWait.Lesson(SetupWait.LessonPhase.Notice), waitFor(readingNotice = true))
        assertEquals(SetupWait.Lesson(SetupWait.LessonPhase.Writing), waitFor(writing))
    }

    @Test
    fun neverWaitsForALessonOneThatALimitHoldsWhateverItsBuildIsOn() {
        val limit = Limit.Reached(LimitTier.Guest)
        assertEquals(SetupWait.Held(limit, null), waitFor(limit = limit))
        assertEquals(SetupWait.Held(limit, writing), waitFor(writing, stop = stop, limit = limit))
        assertEquals(SetupWait.Held(limit, stopped), waitFor(stopped, planReady = true, limit = limit))
        assertEquals(SetupWait.PlanReady, waitFor(planReady = true, planRevealed = true, limit = limit))
    }

    @Test
    fun offersAReadyLessonOneEvenWhenTheRestOfTheBuildStoppedOrWentOnToFinish() {
        assertEquals(SetupWait.LessonReady(ready), waitFor(ready, stop = stop))
        assertEquals(SetupWait.LessonReady(ready), waitFor(ready, planReady = true, planRevealed = false))
    }

    @Test
    fun offersThePlanToALearnerWhoTailoredItAndToOneWhoFinishedLessonOne() {
        assertEquals(SetupWait.PlanReady, waitFor(ready, planReady = true, planRevealed = true))
        assertEquals(SetupWait.PlanReady, waitFor(done, planReady = true))
    }

    @Test
    fun waitsForThePlanAndThenItsNoticeOnceLessonOneIsOver() {
        assertEquals(SetupWait.Plan(notice = false), waitFor(done))
        assertEquals(SetupWait.Plan(notice = true), waitFor(done, planReady = true, readingNotice = true))
    }

    @Test
    fun saysLessonOnesReadsStoppedWhileItsStillBeingWrittenThoughThePlanIsDone() {
        assertEquals(SetupWait.Stopped(lost.failure, lost.retry), waitFor(writing, planReady = true, stop = lost))
        assertEquals(SetupWait.LessonReady(ready), waitFor(ready, planReady = true, stop = lost))
    }

    @Test
    fun offersThePlanWhenItsLessonOneCouldntBeWrittenAndSaysABuildStoppedUntilThen() {
        assertEquals(SetupWait.Stopped(stop.failure, stop.retry), waitFor(stopped, stop = stop))
        assertEquals(SetupWait.Plan(notice = false), waitFor(stopped))
        assertEquals(SetupWait.PlanReady, waitFor(stopped, planReady = true, stop = stop))
    }
}
