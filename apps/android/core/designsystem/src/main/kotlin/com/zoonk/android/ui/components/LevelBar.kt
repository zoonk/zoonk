package com.zoonk.android.ui.components

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

@Composable
fun LevelBar(
    score: Double,
    modifier: Modifier = Modifier,
) {
    val color = MaterialTheme.colorScheme.tertiary
    MeterParts(List(BAND_COUNT) { MeterPart(MeterPart.Fill.Solid(color, bandFill(it, score))) }, modifier)
}

@Composable
fun LevelRangeBar(
    low: Int,
    high: Int,
    modifier: Modifier = Modifier,
) {
    val color = MaterialTheme.colorScheme.tertiary
    val parts =
        List(BAND_COUNT) { band ->
            val fill =
                when {
                    band < low -> MeterPart.Fill.Solid(color)
                    band <= high -> MeterPart.Fill.Place()
                    else -> MeterPart.Fill.Track
                }
            MeterPart(fill)
        }
    MeterParts(parts, modifier)
}

/** A plain level fills half of its band and a plus all of it, so B1 is half of the B1 band and C2 the whole bar. */
fun levelShare(score: Double): Double = if (score >= MAX_SCORE) 1.0 else ((score + HALF_BAND) / BAND_COUNT).coerceAtLeast(0.0)

internal fun bandFill(
    band: Int,
    score: Double,
): Float = (levelShare(score) * BAND_COUNT - band).coerceIn(0.0, 1.0).toFloat()

private const val BAND_COUNT = 6
private const val MAX_SCORE = BAND_COUNT - 1.0
private const val HALF_BAND = 0.5
