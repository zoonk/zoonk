package com.zoonk.android.feature.session

import com.zoonk.android.ui.components.LimitTier
import com.zoonk.api.ApiJson
import com.zoonk.api.models.GoalNext
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test
import java.io.File

class GoalNextTest {
    private val scenarios = ApiJson.parseToJsonElement(File(System.getProperty("zoonk.goalNextFixtures").orEmpty()).readText()).jsonObject

    private fun next(name: String) = ApiJson.decodeFromJsonElement<GoalNext>(scenarios.getValue(name)).toView()

    @Test
    fun readsEveryStopAndWhichOneIsNext() {
        scenarios.forEach { (name, json) ->
            val view = next(name)
            assertNotNull(name, view)
            if (view is GoalNextView.Study) {
                val stops =
                    json.jsonObject
                        .getValue("block")
                        .jsonObject
                        .getValue("stops")
                        .jsonArray
                assertEquals(name, stops.size, view.block.stops.size)
                assertNotNull(name, view.next)
            }
        }
    }

    @Test
    fun aDatedMockIsNextWithOrWithoutABlock() {
        for (name in listOf("dated-mock", "dated-mock-preparing", "dated-mock-finished")) {
            val view = requireNotNull(next(name))
            val mock = view.rows.first()
            assertEquals(name, mock, view.datedMock)
            assertEquals(name, mock, view.next)
            assertEquals(name, 1L, mock.paper?.day)
        }
        val study = studyNext("dated-mock")
        val lesson = study.block.stops.first()
        assertEquals(lesson, study.copy(nextKey = lesson.key).next)
        assertEquals(study.block.stops, study.blockRows)
    }

    @Test
    fun theDaysMistakesWaitOverTheBlock() {
        for (name in listOf("mistakes-waiting", "mistakes-under-way")) {
            val view = studyNext(name)
            val mistakes = requireNotNull(view.mistakes) { name }
            assertEquals(name, StopKind.Mistakes, mistakes.kind)
            assertEquals(name, StopKind.Lesson, view.next?.kind)
            assertEquals(name, mistakes, view.rows.first())
            assertEquals(name, false, mistakes in view.blockRows)
        }
        val mistakes = studyNext("mistakes-waiting").mistakes
        val preparing = GoalNextView.Preparing(writing = false, mistakes = mistakes)
        assertEquals(mistakes, preparing.next)
        assertEquals(listOf(mistakes), preparing.rows)
    }

    @Test
    fun aFinishedGoalListsTheDaysMistakesUnderItsWayOn() {
        val view = requireNotNull(next("mistakes-finished"))
        assertEquals(null, view.next)
        assertEquals(listOf(StopKind.Mistakes), view.rows.map { it.kind })
    }

    @Test
    fun onlyTheLessonsCoreHoldsAreHeld() {
        val held = studyNext("lesson-held")
        assertEquals(listOf(false, true, true), held.block.stops.map { it.hold != null })
        assertEquals(
            LimitTier.Guest,
            held.block.stops[1]
                .hold
                ?.tier,
        )
    }

    @Test
    fun theDaysReviewTakesItsPlaceAfterTheStopItFollows() {
        val later = studyNext("mid-block-review-later")
        assertEquals(1, later.rows.indexOf(later.next))
        assertEquals(StopKind.Review, later.rows[2].kind)
        assertEquals(StopStatus.Later, later.rows[2].status)
        assertEquals(later.block.stops, later.rows.filter { it.kind != StopKind.Review })

        val next = studyNext("review-next")
        assertEquals(StopKind.Review, next.next?.kind)
    }

    @Test
    fun aReviewThatFollowsNoStopComesFirst() {
        val view = studyNext("mid-block-review-later").copy(reviewAfterKey = null)
        assertEquals(StopKind.Review, view.rows.first().kind)
    }

    @Test
    fun aLessonThatCameBackIsOfferedAfterTheBlockAndNeverCounted() {
        val next = studyNext("returning-lesson")
        assertEquals(next.returning, next.rows.last())
        assertEquals(false, next.returning in next.block.stops)
    }

    @Test
    fun aFinishedGoalKeepsTheFightsStillToWin() {
        val fights = (next("finished-fights-left") as GoalNextView.Finished).rows
        assertEquals(true, fights.isNotEmpty() && fights.all { it.kind == StopKind.Trickster && it.canStart })
    }

    @Test
    fun readsEachNextLevelOffer() {
        val level = (next("finished-level") as GoalNextView.Finished).offer as NextLevel.Level
        assertEquals("Living on dividends", level.title)
        assertEquals("Stock market", level.field?.title)
        assertEquals("B2", ((next("finished-aim") as GoalNextView.Finished).offer as NextLevel.Aim).to)
        assertEquals(2, ((next("finished-related") as GoalNextView.Finished).offer as NextLevel.Related).courses.size)
        assertEquals(null, (next("finished") as GoalNextView.Finished).offer)
    }
}
