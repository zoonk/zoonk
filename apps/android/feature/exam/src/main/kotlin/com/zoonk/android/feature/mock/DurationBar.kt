package com.zoonk.android.feature.mock

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp

/**
 * Main's `DurationBar`: a mock's length drawn to scale against the [longest] beside it, cut at each
 * hour, so a few options compare at a glance. [strong] is the one mock a page is about.
 */
@Composable
fun DurationBar(
    minutes: Long,
    longest: Long,
    modifier: Modifier = Modifier,
    strong: Boolean = false,
) {
    val parts =
        List((minutes / MINUTES_PER_HOUR).toInt()) { MINUTES_PER_HOUR } + listOfNotNull((minutes % MINUTES_PER_HOUR).takeIf { it > 0 })
    val share = if (longest > 0) (minutes.toFloat() / longest).coerceIn(0f, 1f) else 1f
    val color = MaterialTheme.colorScheme.onSurface.copy(alpha = if (strong) STRONG else QUIET)

    Row(
        modifier
            .fillMaxWidth(share)
            .height(6.dp)
            .clip(CircleShape)
            .clearAndSetSemantics {},
        horizontalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        parts.forEach { part -> Box(Modifier.weight(part.toFloat()).fillMaxHeight().background(color)) }
    }
}

private const val MINUTES_PER_HOUR = 60L
private const val STRONG = 0.65f
private const val QUIET = 0.25f
