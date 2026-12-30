package com.zoonk.android.feature.brands

import com.zoonk.api.models.LessonVisitInput
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.UUID
import kotlin.time.Duration.Companion.seconds

/** A company reads these counts to learn where people stop, so each thing counts once, and somebody who only looked not at all. */
@OptIn(ExperimentalCoroutinesApi::class)
class LessonVisitTest {
    private val screens = List(4) { UUID.randomUUID() }

    @Test
    fun aVisitCountsFromTheFirstPressAndSaysEachThingOnce() =
        runTest {
            val sent = mutableListOf<LessonVisitInput>()
            val visit = LessonVisit(backgroundScope, sent::add)

            visit.reach(screens[0].toString())
            visit.leave()
            advanceTimeBy(10.seconds)
            assertEquals(emptyList<LessonVisitInput>(), sent)

            visit.open()
            visit.open()
            visit.reach(screens[1].toString())
            visit.reach(screens[0].toString())
            visit.reach(screens[2].toString())
            assertEquals(listOf(LessonVisitInput(opened = true, reached = screens.take(1))), sent)

            advanceTimeBy(5.seconds)
            assertEquals(LessonVisitInput(reached = screens.subList(1, 3)), sent.last())

            visit.reach(screens[3].toString())
            visit.finish()
            visit.finish()
            visit.goOn()
            visit.goOn()
            visit.leave()
            advanceTimeBy(10.seconds)
            assertEquals(
                listOf(LessonVisitInput(finished = true, reached = screens.takeLast(1)), LessonVisitInput(wentOn = true)),
                sent.drop(2),
            )
        }
}
