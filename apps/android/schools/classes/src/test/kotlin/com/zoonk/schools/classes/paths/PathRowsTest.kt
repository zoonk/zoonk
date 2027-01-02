package com.zoonk.schools.classes.paths

import com.zoonk.schools.api.models.FoundStop
import com.zoonk.schools.api.models.PathStop
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PathRowsTest {
    private fun stopOf(
        kind: PathStop.Kind,
        lessonId: String?,
        skillId: String,
        isDone: Boolean,
    ) = PathStop("given", kind, lessonId, null, skillId, "Given", isDone, isOpened = isDone)

    @Test
    fun `an activity several rows are missing is asked for once, and never one that's being made`() {
        val lessonOnIt = unwritten(id(20))
        val asks =
            listOf(
                row(student(1), stops = listOf(lessonOnIt, practice(DISCOUNTS, FoundStop.State.MISSING))),
                row(student(2), stops = listOf(lessonOnIt, practice(FRACTIONS, FoundStop.State.MAKING))),
                row(student(3)).copy(gradeKey = "8"),
            ).listMissing()

        val ask = asks.single()
        assertEquals("9", ask.gradeKey)
        assertEquals(listOf(id(20)), ask.itemIds.map { it.toString() })
        assertEquals(listOf(DISCOUNTS), ask.skillIds.map { it.toString() })
    }

    @Test
    fun `a practice is offered again once it's done, and a lesson isn't`() {
        val done =
            listOf(
                stopOf(PathStop.Kind.PRACTICE, null, DISCOUNTS, isDone = true),
                stopOf(PathStop.Kind.LESSON, LESSON, DISCOUNTS, isDone = true),
            )

        assertFalse(done.has(practice(DISCOUNTS)))
        assertTrue(done.has(lesson))
        assertTrue(listOf(stopOf(PathStop.Kind.PRACTICE, null, DISCOUNTS, isDone = false)).has(practice(DISCOUNTS)))
    }
}
