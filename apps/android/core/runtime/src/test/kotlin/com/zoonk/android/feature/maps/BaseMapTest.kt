package com.zoonk.android.feature.maps

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class BaseMapTest {
    @Test
    fun aTapInsideARegionHitsItAndOneInItsHoleDoesNot() {
        val ring = polygonRings("M0,0L10,0L10,10L0,10ZM3,3L7,3L7,7L3,7Z")
        val region =
            MapRegion(
                "XX",
                "Ringland",
                RegionTone.Focus,
                MapBox(0.0, 0.0, 10.0, 10.0),
                androidx.compose.ui.graphics
                    .Path(),
                ring,
            )

        assertEquals(2, ring.size)
        assertTrue(region.contains(MapPoint(1.0, 1.0)))
        assertFalse(region.contains(MapPoint(5.0, 5.0)))
        assertFalse(region.contains(MapPoint(11.0, 5.0)))
    }

    @Test
    fun theRealDrawingsFindTheStateUnderAPointOnEveryIslandOfAState() {
        val brazil = FixtureBaseMaps.drawn("brazil-states")
        val saoPaulo = brazil.regions.single { it.id == "BR-SP" }.box
        val usa = FixtureBaseMaps.drawn("usa-states")
        val hawaii = usa.drawing.regions.single { it.id == "US-HI" }

        assertEquals("BR-SP", brazil.regionAt(MapPoint(saoPaulo.x + saoPaulo.width * 0.6, saoPaulo.y + saoPaulo.height * 0.5))?.id)
        assertTrue(polygonRings(hawaii.path).size > 1)
        assertEquals("US-HI", usa.regionAt(MapPoint(hawaii.box.x + hawaii.box.width / 2, hawaii.box.y + hawaii.box.height / 2))?.id)
    }

    @Test
    fun aLoadFindsEveryMapItsVisualsAndActivitiesName() {
        val lesson =
            """
            {"steps":[{"content":{"visual":{"kind":"map","baseMapId":"brazil-states"}}},
              {"baseMap":{"baseMapId":"london-1854","places":[]}},{"content":{"visual":{"kind":"map","baseMapId":"brazil-states"}}}]}
            """

        assertEquals(setOf("brazil-states", "london-1854"), baseMapIds(lesson))
        assertEquals(emptySet<String>(), baseMapIds("""{"visual":{"kind":"chart"}}"""))
    }
}
