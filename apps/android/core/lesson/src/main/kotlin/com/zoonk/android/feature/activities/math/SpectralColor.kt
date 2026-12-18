package com.zoonk.android.feature.activities.math

import androidx.compose.ui.graphics.Color
import kotlin.math.pow
import kotlin.math.roundToInt

private val channelStops =
    listOf(
        floatArrayOf(380f, 1f, 0f, 1f),
        floatArrayOf(440f, 0f, 0f, 1f),
        floatArrayOf(490f, 0f, 1f, 1f),
        floatArrayOf(510f, 0f, 1f, 0f),
        floatArrayOf(580f, 1f, 1f, 0f),
        floatArrayOf(645f, 1f, 0f, 0f),
        floatArrayOf(780f, 1f, 0f, 0f),
    )

private val brightnessStops =
    listOf(
        floatArrayOf(380f, 0.3f),
        floatArrayOf(420f, 1f),
        floatArrayOf(700f, 1f),
        floatArrayOf(780f, 0.3f),
    )

private fun interpolate(
    stops: List<FloatArray>,
    nm: Float,
): List<Float> {
    val after = stops.indexOfFirst { it[0] >= nm }.let { if (it < 0) stops.size else it }.coerceAtLeast(1)
    val upper = stops.getOrElse(after) { stops.last() }
    val lower = stops[after - 1]
    val span = upper[0] - lower[0]
    val share = if (span == 0f) 0f else ((nm - lower[0]) / span).coerceIn(0f, 1f)
    return (1 until lower.size).map { lower[it] + (upper[it] - lower[it]) * share }
}

/** The same sRGB color core's `spectralColor` gives a wavelength, so every platform draws a spectral line alike. */
internal fun spectralColor(nm: Double): Color {
    val brightness = interpolate(brightnessStops, nm.toFloat()).first()
    val (red, green, blue) =
        interpolate(channelStops, nm.toFloat()).map { share ->
            (255 * (share * brightness).toDouble().pow(0.8)).roundToInt()
        }
    return Color(red, green, blue)
}
