package com.zoonk.android.feature.plan

import com.zoonk.api.models.PlanPhase
import com.zoonk.api.models.PlanPhaseChaptersInner
import kotlinx.datetime.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PlanRailTest {
    private val plan = learnPlan()
    private val current = plan.phases.first { it.state == PlanPhase.State.CURRENT }
    private val next = plan.phases.first { it.state == PlanPhase.State.UPCOMING }

    private fun PlanPhase.withChapters(vararg states: PlanPhaseChaptersInner.State) =
        copy(chapters = chapters.take(1).let { only -> states.map { only.first().copy(state = it) } })

    @Test
    fun thePlaceHoldsAtThePhaseBeingWorkedThroughWhenTheNextChapterIsInALaterOne() {
        val phases =
            listOf(
                current.withChapters(PlanPhaseChaptersInner.State.DONE),
                next.withChapters(PlanPhaseChaptersInner.State.CURRENT),
            )

        assertEquals(current.index, findPlacePhase(phases))
    }

    @Test
    fun thePlaceIsTheNextChaptersPhaseWhenNoPhaseIsCurrent() {
        val phases =
            listOf(
                current.copy(state = PlanPhase.State.UNFINISHED).withChapters(PlanPhaseChaptersInner.State.UPCOMING),
                next.withChapters(PlanPhaseChaptersInner.State.CURRENT),
            )

        assertEquals(next.index, findPlacePhase(phases))
    }

    @Test
    fun theLessonsHoldThePlaceWhileSomeAreLeft() {
        assertEquals(PhaseEventPlace.Lessons, current.copy(lessonsDone = 3, lessonsTotal = 5).eventPlace())
    }

    @Test
    fun theNextMockHoldsThePlaceOnceTheLessonsAreDone() {
        val phase = current.copy(lessonsDone = 5, lessonsTotal = 5, mocks = current.mocks.copy(count = 1, nextDate = MOCK_DAY))

        assertEquals(PhaseEventPlace.Mock, phase.eventPlace())
    }

    @Test
    fun theTricksterHoldsThePlaceWhenNoMockIsLeft() {
        val phase = current.copy(lessonsDone = 5, lessonsTotal = 5, mocks = current.mocks.copy(count = 0, nextDate = null))

        assertEquals(PhaseEventPlace.Checkpoint, phase.eventPlace())
    }

    @Test
    fun aPhaseWithNothingLeftHasNoPlace() {
        val phase =
            current.copy(
                lessonsDone = 5,
                lessonsTotal = 5,
                mocks = current.mocks.copy(count = 0, nextDate = null),
                checkpoint = plan.phases.first().checkpoint,
            )

        assertNull(phase.eventPlace())
    }

    private companion object {
        val MOCK_DAY = LocalDate(2026, 11, 7)
    }
}
