package com.zoonk.android.feature.plan

import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RoadLayoutTest {
    @Test
    fun theBuddyHasItsOwnPlaceBeforeACloserAndTheFinalFlag() {
        val marks = listOf(RoadMark(3, "Light"), RoadMark(3, "Call", RoadCloser.Call))
        val road = Road(marks, current = 1, goal = "Photography", reachesGoal = true)
        val closer = RoadLayout(road, 640.dp, null, false)
        val finished = RoadLayout(road.copy(current = marks.size), 640.dp, null, false)

        assertEquals(320.dp, closer.here)
        assertEquals(closer.here - closer.x(0), closer.x(1) - closer.here)
        assertEquals(finished.here - finished.x(1), finished.flag - finished.here)
    }

    @Test
    fun resizingKeepsTheNextStageInReachAndItsTargetClearOfTheFlag() {
        val stages = (1L..12L).map { RoadMark(it, "") }
        for (large in listOf(false, true)) {
            for (width in 320..1000) {
                val road = Road(stages, current = 0, goal = "", reachesGoal = true)
                val layout = RoadLayout(road, width.dp, null, large)
                val visible = layout.visible(0.dp)
                val centers = visible.map { layout.x(it) } + layout.flag
                assertTrue("Missing next stage at $width dp", 0 in visible && 1 in visible)
                assertTrue("Overlapping targets at $width dp", centers.zipWithNext().all { (a, b) -> b - a >= layout.target })
            }
        }
    }
}
