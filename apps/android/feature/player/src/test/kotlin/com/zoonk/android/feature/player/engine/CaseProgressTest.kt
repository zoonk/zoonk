package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.caseStep
import com.zoonk.android.feature.player.chartCaseStep
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.Situation.Choice
import com.zoonk.android.feature.player.model.StepContent
import org.junit.Assert.assertEquals
import org.junit.Test

class CaseProgressTest {
    @Test
    fun aMeterAtItsLimitShowsTheActualChange() {
        val case = caseStep("support").content as StepContent.Case
        val meter = case.meterHistory(listOf(Choice("n1", "ask"))).last().single()
        assertEquals(100L, meter.value)
        assertEquals(20L, meter.change)
    }

    @Test
    fun theSameOutcomeCanPassOrFailDependingOnEarlierMoves() {
        val step = chartCaseStep("scan")

        fun path(first: String) = LessonAnswer.Simulation(listOf(Choice("start", first), Choice("fine", "park-c-anyway")))
        val failed = gradeOnDevice(step, path("park-a"))
        val passed = gradeOnDevice(step, path("fine-scan"))
        assertEquals(0.25, failed?.score)
        assertEquals(false, failed?.isCorrect)
        assertEquals(0.75, passed?.score)
        assertEquals(true, passed?.isCorrect)
        assertEquals(failed?.feedback, passed?.feedback)
        assertEquals(null, gradeOnDevice(step, LessonAnswer.Simulation(listOf(Choice("start", "park-a")))))
    }

    @Test
    fun theDebriefOffersPracticeForTheSkillMostNotesSaidToImprove() {
        val case = caseStep("support").content as StepContent.Case
        val answer = LessonAnswer.Simulation(listOf(Choice("n1", "quote")))
        val progress = case.progress(answer, 2) as CaseProgress.Ended
        val debrief = caseDebrief(case.content, progress.steps)
        assertEquals("listen", debrief.practice?.id)
        assertEquals(listOf("Listen before quoting rules."), debrief.improve.map { it.text })
    }
}
