package com.zoonk.android.feature.mock.result

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.zoonkType

/**
 * Main's `BandScale`: where an estimate's range ([low] to [high]) sits on its scale ([min] to [max]); the wider the band,
 * the less sure the estimate. [page] is the one a screen leads with, its scale's ends written under it. The numbers are
 * read elsewhere, so it's drawn only.
 */
@Composable
internal fun BandScale(
    low: Double,
    high: Double,
    min: Double,
    max: Double,
    modifier: Modifier = Modifier,
    page: Boolean = false,
    previous: Double? = null,
) {
    val (start, width) = band(low, high, min, max)
    val locale = currentLocale()

    Column(modifier.clearAndSetSemantics {}, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        BoxWithConstraints(
            Modifier
                .fillMaxWidth()
                .height(if (page) PAGE_HEIGHT else ROW_HEIGHT)
                .clip(CircleShape)
                .background(MaterialTheme.colorScheme.surfaceContainerHighest),
        ) {
            val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
            val offset = maxWidth * (if (rtl) 1f - start - width else start)
            Box(
                Modifier
                    .offset(x = offset)
                    .width(maxWidth * width)
                    .fillMaxHeight()
                    .clip(CircleShape)
                    .background(MaterialTheme.colorScheme.tertiary),
            )
            if (previous != null && max > min) {
                val position = ((previous - min) / (max - min)).coerceIn(0.0, 1.0).toFloat()
                Box(
                    Modifier
                        .offset(
                            x = (maxWidth - 2.dp) * (if (rtl) 1f - position else position),
                        ).width(2.dp)
                        .fillMaxHeight()
                        .background(MaterialTheme.colorScheme.onSurface),
                )
            }
        }
        if (page) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(formatNumber(min, locale), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data)
                Text(formatNumber(max, locale), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data)
            }
        }
    }
}

internal fun band(
    low: Double,
    high: Double,
    min: Double,
    max: Double,
): Pair<Float, Float> {
    val span = max - min
    if (span <= 0) return 0f to 1f
    val start = ((low - min) / span).coerceIn(0.0, 1.0)
    val width = maxOf(LEAST_WIDTH, (high - low) / span).coerceAtMost(1 - start)
    return start.toFloat() to width.toFloat()
}

private const val LEAST_WIDTH = 0.02
private val PAGE_HEIGHT = 10.dp
private val ROW_HEIGHT = 6.dp
