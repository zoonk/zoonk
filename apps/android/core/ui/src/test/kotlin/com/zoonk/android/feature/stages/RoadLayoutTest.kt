package com.zoonk.android.feature.stages

import androidx.compose.ui.unit.dp
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.RoadCurrent
import com.zoonk.api.models.RoadStage
import com.zoonk.api.models.StageCloser
import com.zoonk.api.models.StageState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

class RoadLayoutTest {
    @Test
    fun onlyTheNextCallInAllStagesReturnsToStartItOnLearn() {
        val id = UUID(0, 1)
        val call = StageCloser(StageCloser.Kind.CALL, id, StageCloser.State.CURRENT, "call")
        val fight = StageCloser(StageCloser.Kind.TRICKSTER, id, StageCloser.State.DONE, "fight")
        val road =
            com.zoonk.api.models
                .Road(
                    RoadCurrent(42, 2),
                    listOf(RoadStage(fight, 41, 1, StageState.DONE, "Light"), RoadStage(call, 42, 2, StageState.DONE, "Color")),
                    2,
                ).toRoad("Photography")

        assertEquals(3, road.current)
        assertEquals(listOf(AppRoute.Stage(41), AppRoute.Challenge(id.toString()), AppRoute.Learn, null), road.marks.map { it.route })
        assertEquals(road.marks[1].route, fight.inStages())
        assertEquals(AppRoute.Learn, call.inStages())
        StageCloser.State.entries.filter { it != StageCloser.State.CURRENT }.forEach {
            assertNull(call.copy(state = it).inStages())
        }
    }

    @Test
    fun theBuddyStandsBeforeACloserThenBesideTheFlag() {
        val marks = listOf(RoadMark(3, "Light"), RoadMark(3, "Call", RoadCloser.Call))
        val road = Road(marks, current = 1, goal = "Photography", reachesGoal = true)
        val closer = RoadLayout(road, 640.dp, null, false)
        val finished = RoadLayout(road.copy(current = marks.size), 640.dp, null, false)

        assertEquals(616.dp, closer.flag)
        assertEquals(closer.here - closer.x(0), closer.x(1) - closer.here)
        assertTrue(finished.flag - finished.here in 24.dp..32.dp)
        val landing = RoadLayout(road.copy(current = marks.size), 390.dp, null, false, fromStage = 3)
        assertTrue(landing.travel > 0.dp)
        assertTrue(landing.flag - landing.here in 36.dp..48.dp)
    }

    @Test
    fun thePagesRoadStartsOnTheEdgeAndItsFlagStaysAsTheBuddyWalksUpToIt() {
        val marks = (1L..12L).map { RoadMark(it, "") }
        val road = { current: Int -> RoadLayout(Road(marks, current, goal = "", reachesGoal = true), 390.dp, null, false) }

        assertEquals(38.dp, road(0).here)
        assertEquals(34.dp, road(1).x(0))
        assertEquals(road(5).here, road(6).here)
        assertEquals(setOf(366.dp), (0..12).map { road(it).flag }.toSet())
        assertEquals(road(10).here + 66.dp, road(11).here)
    }

    @Test
    fun aWholePlanThatFitsSpreadsFromOneEdgeToTheOther() {
        for (current in 0..4) {
            val road = Road((1L..4L).map { RoadMark(it, "") }, current, goal = "", reachesGoal = true)
            val layout = RoadLayout(road, 800.dp, null, false)
            assertEquals(if (current == 0) 38f else 34f, layout.x(0).value, 0.01f)
            assertEquals(776f, layout.flag.value, 0.01f)
            assertEquals(listOf(0, 1, 2, 3), layout.visible())
        }
    }

    @Test
    fun finishingAheadCentersItsCheckWithoutMovingTheLearner() {
        val road = Road((11L..19L).map { RoadMark(it, "") }, current = 0, goal = "Photography", reachesGoal = false)
        val layout = RoadLayout(road, 390.dp, null, false, fromStage = 14)
        assertEquals(195.dp, layout.x(layout.finished))
        assertEquals(layout.x(0), layout.here)
        assertEquals(0.dp, layout.travel)
        assertTrue(3 in layout.visible())
    }

    @Test
    fun resizingKeepsTheNextStageInReachAndItsTargetClearOfTheFlag() {
        val stages = (1L..12L).map { RoadMark(it, "") }
        for (large in listOf(false, true)) {
            for (width in 320..1000) {
                val road = Road(stages, current = 0, goal = "", reachesGoal = true)
                val layout = RoadLayout(road, width.dp, null, large)
                val visible = layout.visible()
                val centers = visible.map { layout.x(it) } + layout.flag
                assertTrue("Missing next stage at $width dp", 0 in visible && 1 in visible)
                assertTrue("Overlapping targets at $width dp", centers.zipWithNext().all { (a, b) -> b - a >= layout.target })
            }
        }
    }
}
