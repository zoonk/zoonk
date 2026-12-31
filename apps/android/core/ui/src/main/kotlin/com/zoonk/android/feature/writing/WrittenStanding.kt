package com.zoonk.android.feature.writing

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.api.models.WrittenPartPoints
import com.zoonk.api.models.WrittenPartPointsMinimum

/** The part's minimum, unless its unit is one this version can't place: then it reads as having none. */
fun WrittenPartPoints.readableMinimum(): WrittenPartPointsMinimum? =
    minimum?.takeIf { it.unit != WrittenPartPointsMinimum.Unit.UNKNOWN_DEFAULT_OPEN_API }

fun WrittenPartPoints.minimumPoints(): Double? {
    val minimum = readableMinimum() ?: return null
    if (minimum.unit != WrittenPartPointsMinimum.Unit.PERCENT) return minimum.value
    return max?.let { minimum.value / PERCENT * it }
}

/** Where the minimum falls on the part's scale, as a share of it. */
fun WrittenPartPoints.minimumShare(): Double? =
    readableMinimum()?.let { minimumShare(it.unit == WrittenPartPointsMinimum.Unit.PERCENT, it.value, max) }

/**
 * A written part's estimate beside its own minimum, as Main's `WrittenStandingLine` says it. Reaching it is only ever
 * "likely": the estimate comes from how closely graders' marks match the board's. An estimate that doesn't surely reach
 * it gets the minimum alone, and one that can't be judged says so, since it would read as a pass.
 */
@Composable
fun WrittenStandingLine(part: WrittenPartPoints) {
    if (part.range == null) return
    val minimum = part.minimumPoints() ?: return
    val points = formatPoints(minimum, currentLocale())
    val muted = MaterialTheme.colorScheme.onSurfaceVariant

    when (part.standing) {
        WrittenPartPoints.Standing.MET -> {
            MarkedLine(stringResource(R.string.plan_written_above_minimum, points), muted, R.drawable.ic_check)
        }

        WrittenPartPoints.Standing.BELOW, WrittenPartPoints.Standing.OVERLAPS -> {
            MarkedLine(stringResource(R.string.plan_written_minimum, points), muted)
        }

        WrittenPartPoints.Standing.UNMEASURED -> {
            MarkedLine(stringResource(R.string.plan_written_cant_say, points), muted)
        }

        WrittenPartPoints.Standing.UNKNOWN_DEFAULT_OPEN_API, null -> {}
    }
}

/**
 * A row's small line led by a mark in the line's own color, the mark as tall as the line, so every row in a list starts
 * its words at one edge and a verdict reads in words and shape, not only in color.
 */
@Composable
fun MarkedLine(
    text: String,
    color: Color,
    @DrawableRes icon: Int? = null,
) {
    val style = MaterialTheme.typography.bodySmall
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        icon?.let {
            Icon(painterResource(it), null, Modifier.size(with(LocalDensity.current) { style.lineHeight.toDp() }), tint = color)
        }
        Text(text, color = color, style = style)
    }
}

private const val PERCENT = 100.0
