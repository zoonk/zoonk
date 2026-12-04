package com.zoonk.android.feature.plan

import com.zoonk.api.models.PlanPhase
import com.zoonk.api.models.PlanPhaseChaptersInner
import com.zoonk.api.models.PlanPhaseCheckpoint
import kotlinx.datetime.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PlanRailTest {
    private val plan = learnPlan()
    private val current = plan.phases.first { it.state == PlanPhase.State.CURRENT }
    private val next = plan.phases.first { it.state == PlanPhase.State.UPCOMING }

    private fun upcomingCheckpoint(date: LocalDate) =
        plan.phases.firstNotNullOf { it.checkpoint }.copy(date = date, state = PlanPhaseCheckpoint.State.UPCOMING)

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
        val phase =
            current.copy(
                lessonsDone = 5,
                lessonsTotal = 5,
                mocks = current.mocks.copy(count = 1, nextDate = MOCK_DAY),
                checkpoint = upcomingCheckpoint(LocalDate(2027, 3, 3)),
            )

        assertEquals(PhaseEventPlace.Mock, phase.eventPlace())
    }

    @Test
    fun theTricksterHoldsThePlaceWhenItComesBeforeTheNextMock() {
        val phase =
            current.copy(
                lessonsDone = 5,
                lessonsTotal = 5,
                mocks = current.mocks.copy(count = 1, nextDate = MOCK_DAY),
                checkpoint = upcomingCheckpoint(LocalDate(2026, 11, 2)),
            )

        assertEquals(PhaseEventPlace.Checkpoint, phase.eventPlace())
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

    private fun orderOf(
        checkpoint: PlanPhaseCheckpoint?,
        mockDay: LocalDate? = MOCK_DAY,
    ) = current.copy(checkpoint = checkpoint, mocks = current.mocks.copy(count = 1, nextDate = mockDay)).orderedEvents()

    @Test
    fun theMockComesFirstWhenItIsDueBeforeTheTrickster() {
        assertEquals(
            listOf(PhaseEventPlace.Mock, PhaseEventPlace.Checkpoint),
            orderOf(upcomingCheckpoint(LocalDate(2026, 11, 20))),
        )
    }

    @Test
    fun theTricksterComesFirstWhenItIsDueBeforeTheMock() {
        assertEquals(
            listOf(PhaseEventPlace.Checkpoint, PhaseEventPlace.Mock),
            orderOf(upcomingCheckpoint(LocalDate(2026, 11, 2))),
        )
    }

    @Test
    fun theMockComesFirstOnTheSameDay() {
        assertEquals(listOf(PhaseEventPlace.Mock, PhaseEventPlace.Checkpoint), orderOf(upcomingCheckpoint(MOCK_DAY)))
    }

    @Test
    fun aWonTricksterComesBeforeTheMockStillAheadWhichHoldsThePlace() {
        val won = upcomingCheckpoint(LocalDate(2026, 11, 20)).copy(state = PlanPhaseCheckpoint.State.DONE)
        val phase =
            current.copy(lessonsDone = 5, lessonsTotal = 5, checkpoint = won, mocks = current.mocks.copy(count = 1, nextDate = MOCK_DAY))

        assertEquals(listOf(PhaseEventPlace.Checkpoint, PhaseEventPlace.Mock), phase.orderedEvents())
        assertEquals(PhaseEventPlace.Mock, phase.eventPlace())
    }

    @Test
    fun aPhaseListsOnlyTheEventsItHas() {
        assertEquals(listOf(PhaseEventPlace.Checkpoint), orderOf(upcomingCheckpoint(MOCK_DAY), mockDay = null))
        assertEquals(listOf(PhaseEventPlace.Mock), orderOf(null))
        assertEquals(emptyList<PhaseEventPlace>(), orderOf(null, mockDay = null))
    }

    private companion object {
        val MOCK_DAY = LocalDate(2026, 11, 7)
    }
}
