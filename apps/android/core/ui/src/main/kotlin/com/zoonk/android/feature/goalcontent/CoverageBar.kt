package com.zoonk.android.feature.goalcontent

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.layoutNoWords

/** Main's progress bar: studied in blue, then known in gray, on the track; hidden from TalkBack. */
@Composable
fun CoverageBar(
    studied: Double,
    modifier: Modifier = Modifier,
    known: Double = 0.0,
) {
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val studiedColor = MaterialTheme.colorScheme.tertiary
    val knownColor = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = KNOWN_ALPHA)
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val studiedShare = studied.coerceIn(0.0, 1.0).toFloat()
    val knownShare = known.coerceIn(0.0, 1.0 - studiedShare).toFloat()

    Canvas(
        modifier
            .fillMaxWidth()
            .height(BAR_HEIGHT)
            .clip(RoundedCornerShape(BAR_CORNER))
            .layoutNoWords()
            .clearAndSetSemantics {},
    ) {
        drawRect(track)
        val studiedWidth = size.width * studiedShare
        val knownWidth = size.width * knownShare

        fun x(
            start: Float,
            width: Float,
        ) = if (rtl) size.width - start - width else start
        drawRect(studiedColor, Offset(x(0f, studiedWidth), 0f), Size(studiedWidth, size.height))
        drawRect(knownColor, Offset(x(studiedWidth, knownWidth), 0f), Size(knownWidth, size.height))
    }
}

private enum class LegendDot { Studied, Known, New }

/**
 * Main's `CoverageLegend`: what the coverage bar's parts are, in its order. The words beside the bar say the numbers,
 * so TalkBack skips it.
 */
@Composable
fun CoverageLegend(modifier: Modifier = Modifier) {
    FlowRow(
        modifier.clearAndSetSemantics {},
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        LegendItem(LegendDot.Studied, stringResource(R.string.goalcontent_studied))
        LegendItem(LegendDot.Known, stringResource(R.string.goalcontent_known))
        LegendItem(LegendDot.New, stringResource(R.string.goalcontent_new))
    }
}

/** Says what an exam's meters measure where each row leads with another number. */
@Composable
fun PreparationLegend(modifier: Modifier = Modifier) {
    Box(modifier.clearAndSetSemantics {}) {
        LegendItem(LegendDot.Studied, stringResource(R.string.plan_your_preparation))
    }
}

@Composable
private fun LegendItem(
    dot: LegendDot,
    label: String,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        LegendMark(dot)
        Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelMedium)
    }
}

@Composable
private fun LegendMark(dot: LegendDot) {
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f)
    val modifier = Modifier.size(6.dp)
    when (dot) {
        LegendDot.Studied -> FilledDot(MaterialTheme.colorScheme.tertiary, modifier)
        LegendDot.Known -> FilledDot(quiet, modifier)
        LegendDot.New -> Box(modifier.border(1.dp, quiet, CircleShape))
    }
}

@Composable
fun FilledDot(
    color: Color,
    modifier: Modifier,
) {
    Canvas(modifier) { drawCircle(color) }
}

private const val KNOWN_ALPHA = 0.7f

private val BAR_HEIGHT = 6.dp

private val BAR_CORNER = 3.dp
