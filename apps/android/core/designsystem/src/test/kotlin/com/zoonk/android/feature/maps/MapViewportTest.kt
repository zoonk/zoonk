package com.zoonk.android.feature.maps

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Main's `map-viewport.test.ts`, with the values its `fitViewport` returns. */
class MapViewportTest {
    @Test
    fun showsTheWholeMapWhenThereIsNothingToFrame() {
        assertEquals(MapBox(0.0, 0.0, 1000.0, 500.0), fitViewport(1000.0, 500.0, maxZoom = 4.0, points = emptyList()))
    }

    @Test
    fun zoomsInOnClusteredPlacesNoFurtherThanTheMapsDetailAllows() {
        val points = listOf(MapPoint(600.0, 200.0), MapPoint(610.0, 205.0))
        assertEquals(MapBox(480.0, 125.0, 250.0, 155.0), fitViewport(1000.0, 500.0, maxZoom = 4.0, points = points))
    }

    @Test
    fun keepsAShapeAPhoneCanShowAndStaysOnTheMap() {
        val points = listOf(MapPoint(20.0, 20.0), MapPoint(980.0, 40.0))
        assertEquals(MapBox(0.0, 0.0, 1000.0, 500.0), fitViewport(1000.0, 500.0, maxZoom = 4.0, points = points))
    }

    @Test
    fun keepsTheMapShortEnoughForAWideScreen() {
        assertEquals(
            MapBox(343.75, 187.5, 312.5, 125.0),
            fitViewport(1000.0, 500.0, maxZoom = 4.0, points = listOf(MapPoint(500.0, 250.0)), maxAspect = 0.4),
        )
    }

    @Test
    fun leavesOnlyAMarginAroundRegionsWhenToldNotToSpread() {
        val box = fitViewport(1000.0, 500.0, maxZoom = 4.0, points = listOf(MapPoint(100.0, 100.0), MapPoint(600.0, 400.0)), spread = 0.1)

        assertTrue(box.width < 700)
        assertTrue(box.x < 100 && box.x + box.width > 600)
    }
}
