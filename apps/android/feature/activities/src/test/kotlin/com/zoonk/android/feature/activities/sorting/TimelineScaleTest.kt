package com.zoonk.android.feature.activities.sorting

import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.activities.interaction
import com.zoonk.android.feature.activities.timelineAnswer
import com.zoonk.android.feature.activities.timelineHits
import com.zoonk.android.feature.activities.timelinePlacements
import com.zoonk.api.models.ActivityExpectedAnswer
import org.junit.Assert.assertEquals
import org.junit.Test

/** Main's `timeline-scale.test.ts`. */
class TimelineScaleTest {
    @Test
    fun marksTheYearsSentAgainstTheLessonWindows() {
        val expected = ActivityFixtures.expected("timeline").interaction as ActivityExpectedAnswer.ActivityExpectedTimelineValue
        val guesses = listOf("moon" to -2000L, "cleo" to -3000L)
        val answer = timelineAnswer(guesses)
        assertEquals(guesses, answer.timelinePlacements)
        assertEquals(emptySet<String>(), timelineHits(answer, expected.value.targets))
        val near = timelineAnswer(listOf("moon" to 2000L, "cleo" to -50L))
        assertEquals(setOf("moon", "cleo"), timelineHits(near, expected.value.targets))
    }

    @Test
    fun writesNegativeYearsAsBceAndAddsCeOnlyWhenTheAxisReachesBce() {
        assertEquals(30L to Era.Bce, yearLabel(-30, start = -3000))
        assertEquals(1969L to Era.Ce, yearLabel(1969, start = -3000))
        assertEquals(1969L to null, yearLabel(1969, start = 1900))
    }

    @Test
    fun movesAboutAHundredthOfTheAxisInARoundNumberOfYears() {
        assertEquals(listOf(50L, 1L, 1L), listOf(yearStep(-3000, 2000), yearStep(1900, 2000), yearStep(1914, 1918)))
    }

    @Test
    fun landsOnAStepFromTheStartAndStaysOnTheAxis() {
        assertEquals(-50L, snapYear(-37.0, start = -3000, end = 2000))
        assertEquals(2000L, snapYear(2400.0, start = -3000, end = 2000))
        assertEquals(1917L, snapYear(1916.4, start = 1910, end = 1920))
    }

    @Test
    fun skipsTheMissingYearZero() {
        assertEquals(listOf(1L, 1998L, 4L), listOf(yearsBetween(-1, 1), yearsBetween(1969, -30), yearsBetween(1914, 1918)))
    }

    @Test
    fun movesThroughTheEraWithoutAYearZero() {
        assertEquals(1L, yearAtIndex(yearIndex(-1) + 1))
        assertEquals(-1L, yearAtIndex(yearIndex(1) - 1))
        assertEquals(listOf(-1L, 1L), yearTicks(-1, 1))
    }
}
