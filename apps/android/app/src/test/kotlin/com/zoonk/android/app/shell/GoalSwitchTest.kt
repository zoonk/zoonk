package com.zoonk.android.app.shell

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class GoalSwitchTest {
    private val goal = UUID.fromString("00000000-0000-0000-0000-000000000002")

    @Test
    fun aSavedSwitchStaysPendingUntilTheTabsShowTheGoal() =
        runTest {
            val switch = GoalSwitch { true }

            assertEquals(true, switch.select(goal, shown = emptyList(), shows = { false }))
            assertEquals(goal, switch.pending.value)
            switch.settle(goal)
            assertNull(switch.pending.value)
        }

    @Test
    fun aRefusedSwitchEndsAtOnce() =
        runTest {
            val switch = GoalSwitch { false }

            assertEquals(false, switch.select(goal, shown = emptyList(), shows = { false }))
            assertNull(switch.pending.value)
        }

    @Test
    fun aSecondPickOwnsTheResultWhileTheFirstSaves() =
        runTest {
            val saved = CompletableDeferred<Boolean>()
            val made = mutableListOf<UUID>()
            val switch =
                GoalSwitch {
                    made += it
                    saved.await()
                }

            launch { assertNull(switch.select(goal, shown = emptyList(), shows = { true })) }
            runCurrent()
            assertTrue(switch.saving.value)
            val latest = UUID.randomUUID()
            launch { assertEquals(true, switch.select(latest, shown = emptyList(), shows = { true })) }
            runCurrent()
            assertEquals(latest, switch.pending.value)
            saved.complete(true)
            runCurrent()

            assertEquals(listOf(goal, latest), made)
            assertFalse(switch.saving.value)
            assertNull(switch.pending.value)
        }
}
