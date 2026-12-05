package com.zoonk.android.feature.activities.sorting

import org.junit.Assert.assertEquals
import org.junit.Test

/** Main's `timeline-scale.test.ts`. */
class TimelineScaleTest {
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
        assertEquals(1917L, snapYear(1917.4, start = 1910, end = 1920))
    }

    @Test
    fun skipsTheMissingYearZero() {
        assertEquals(listOf(1L, 1998L, 4L), listOf(yearsBetween(-1, 1), yearsBetween(1969, -30), yearsBetween(1914, 1918)))
    }

    @Test
    fun ordersByYearThenByWhenTheLearnerPlacedThem() {
        assertEquals(listOf("cleo", "pyramid", "moon"), placedOrder(listOf("moon" to 1969L, "cleo" to -50L, "pyramid" to -50L)))
    }
}
