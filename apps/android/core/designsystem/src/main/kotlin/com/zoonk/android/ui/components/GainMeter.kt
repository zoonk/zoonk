package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

/**
 * Main's `GainMeter` in a column (`size="line"`): what there was [before] plus what was just
 * [gained], each a share of the whole, 0 to 1. The gain is the lighter part at the meter's own
 * height, so it reads as the new piece without a word.
 */
@Composable
fun GainMeter(
    before: Float,
    gained: Float,
    modifier: Modifier = Modifier,
    contentDescription: String? = null,
) {
    val had = before.coerceIn(0f, 1f)
    val gain = gained.coerceIn(0f, 1f - had)
    val rest = 1f - had - gain
    val success = MaterialTheme.colorScheme.tertiary

    MeterParts(
        listOfNotNull(
            MeterPart(MeterPart.Fill.Solid(success), had).takeIf { had > 0f },
            MeterPart(MeterPart.Fill.Solid(success.copy(alpha = GAIN_ALPHA)), gain).takeIf { gain > 0f },
            MeterPart(MeterPart.Fill.Track, rest).takeIf { rest > 0f },
        ),
        modifier,
        contentDescription = contentDescription,
    )
}

private const val GAIN_ALPHA = 0.45f
