package com.zoonk.android.feature.activities.math

import androidx.compose.ui.graphics.Color
import org.junit.Assert.assertEquals
import org.junit.Test

/** Expected values are what core's `spectral-color.ts` returns, so a line is the same color on every platform. */
class SpectralColorTest {
    @Test
    fun wavelengthsDrawTheColorsCoreGives() {
        mapOf(
            380.0 to Color(97, 0, 97),
            410.0 to Color(126, 0, 219),
            434.0 to Color(40, 0, 255),
            486.0 to Color(0, 239, 255),
            510.0 to Color(0, 255, 0),
            589.0 to Color(255, 226, 0),
            656.0 to Color(255, 0, 0),
            780.0 to Color(97, 0, 0),
        ).forEach { (nm, color) -> assertEquals("$nm nm", color, spectralColor(nm)) }
    }
}
