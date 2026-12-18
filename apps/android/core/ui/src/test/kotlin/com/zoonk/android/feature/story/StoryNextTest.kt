package com.zoonk.android.feature.story

import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.TODAY_GOAL
import com.zoonk.android.feature.session.goalNext
import com.zoonk.android.feature.session.toView
import com.zoonk.android.navigation.AppRoute
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class StoryNextTest {
    private fun after(name: String) = StoryNext(TODAY_GOAL, goalNext(name).toView())

    private val upNext = AppRoute.Session(goalId = TODAY_GOAL.toString())

    @Test
    fun aStoryEndsOnWhatsNextOnlyWhenItCanStartAtOnce() {
        assertEquals(after("review-next").next, after("review-next").ready)
        assertNull(after("lesson-being-written").ready)
        assertEquals(upNext, after("lesson-being-written").route)
    }

    @Test
    fun withNothingNextYetTheLastContinueGoesToToday() {
        listOf("preparing", "preparing-writing", "finished-level").forEach { name ->
            assertNull(name, after(name).ready)
            assertEquals(name, AppRoute.Today, after(name).route)
        }
        val unowned = StoryNext(goalId = null, next = goalNext("first-block").toView() as GoalNextView.Study)
        assertNull(unowned.ready)
        assertEquals(AppRoute.Today, unowned.route)
    }
}
