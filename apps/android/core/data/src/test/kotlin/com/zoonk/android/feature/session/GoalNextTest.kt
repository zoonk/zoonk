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
import java.util.UUID

class GoalNextTest {
    private val scenarios = ApiJson.parseToJsonElement(File(System.getProperty("zoonk.goalNextFixtures").orEmpty()).readText()).jsonObject

    private fun next(name: String) = ApiJson.decodeFromJsonElement<GoalNext>(scenarios.getValue(name)).toView()

    private fun onSet(name: String) = next(name) as GoalNextView.OnSet

    @Test
    fun readsEveryStopAndWhichOneIsNext() {
        scenarios.forEach { (name, json) ->
            val view = next(name)
            assertNotNull(name, view)
            if (view is GoalNextView.OnSet) {
                val stops =
                    json.jsonObject
                        .getValue("set")
                        .jsonObject
                        .getValue("stops")
                        .jsonArray
                assertEquals(name, stops.size, view.set.stops.size)
                assertNotNull(name, view.next)
            }
        }
    }

    @Test
    fun aDatedMockOpensItsOwnTurnWithOrWithoutASet() {
        val turnId = UUID.fromString("2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f5601")
        for (name in listOf("dated-mock", "dated-mock-preparing", "dated-mock-finished")) {
            val view = requireNotNull(next(name))
            val mock = view.rows.first()
            assertEquals(mock, view.next)
            assertEquals(StopRef(TODAY_GOAL, turnId, "mock:$turnId"), view.ref(TODAY_GOAL, mock))
            assertEquals(1L, mock.paper?.day)
        }
        val set = onSet("dated-mock")
        val lesson = set.set.stops.first()
        assertEquals(lesson, set.copy(nextKey = lesson.key).next)
        assertEquals(set.set.id, set.ref(TODAY_GOAL, lesson).setId)
    }

    @Test
    fun onlyTheLessonsCoreHoldsAreHeld() {
        val held = onSet("lesson-held")
        assertEquals(listOf(false, true, true), held.set.stops.map { it.hold != null })
        assertEquals(
            LimitTier.Guest,
            held.set.stops[1]
                .hold
                ?.tier,
        )
    }

    @Test
    fun theDaysReviewTakesItsPlaceAfterTheStopItFollows() {
        val later = onSet("mid-set-review-later")
        assertEquals(1, later.rows.indexOf(later.next))
        assertEquals(StopKind.Review, later.rows[2].kind)
        assertEquals(StopStatus.Later, later.rows[2].status)
        assertEquals(later.set.stops, later.rows.filter { it.kind != StopKind.Review })

        val next = onSet("review-next")
        assertEquals(StopKind.Review, next.next?.kind)
    }

    @Test
    fun aReviewThatFollowsNoStopComesFirst() {
        val view = onSet("mid-set-review-later").copy(reviewAfterKey = null)
        assertEquals(StopKind.Review, view.rows.first().kind)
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
