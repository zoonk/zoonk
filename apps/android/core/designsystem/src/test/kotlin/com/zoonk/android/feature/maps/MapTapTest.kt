package com.zoonk.android.feature.maps

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.unit.Density
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Main's `map-hit.test.ts`: which listed region a tap picks. */
class MapTapTest {
    private val density = Density(1f)
    private val bahia = "BR-BA" to MapBox(100.0, 100.0, 120.0, 140.0)
    private val federalDistrict = "BR-DF" to MapBox(60.0, 200.0, 8.0, 5.0)
    private val sergipe = "BR-SE" to MapBox(230.0, 90.0, 12.0, 14.0)

    @Test
    fun theListedRegionUnderTheFingerWins() {
        assertEquals("BR-BA", pickMapRegion("BR-BA", Offset(150f, 150f), listOf(bahia, federalDistrict), density))
    }

    @Test
    fun aTapBesideATinyRegionPicksItButNeverABigNeighbor() {
        assertEquals("BR-DF", pickMapRegion(null, Offset(80f, 202f), listOf(bahia, federalDistrict), density))
        assertNull(pickMapRegion(null, Offset(95f, 150f), listOf(bahia), density))
    }

    @Test
    fun theNearestTinyRegionWinsAndOneTooFarIsNoPick() {
        assertEquals("BR-SE", pickMapRegion(null, Offset(244f, 96f), listOf(federalDistrict, sergipe), density))
        assertNull(pickMapRegion(null, Offset(64f, 240f), listOf(federalDistrict), density))
    }

    @Test
    fun aRegionTheMapDoesntListFallsBackToTheTinyRegionsBesideIt() {
        assertEquals("BR-DF", pickMapRegion("BR-GO", Offset(70f, 210f), listOf(bahia, federalDistrict), density))
        assertNull(pickMapRegion("BR-GO", Offset(20f, 20f), listOf(bahia, federalDistrict), density))
    }

    @Test
    fun theLimitsAreOnScreenSoTheyGrowWithDensity() {
        assertEquals("BR-DF", pickMapRegion(null, Offset(100f, 405f), listOf("BR-DF" to MapBox(120.0, 400.0, 16.0, 10.0)), Density(2f)))
    }
}
