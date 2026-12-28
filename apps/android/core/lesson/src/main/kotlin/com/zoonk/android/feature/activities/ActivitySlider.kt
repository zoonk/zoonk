package com.zoonk.android.feature.activities

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.SliderState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.player.drawing.ToolHand
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import kotlin.math.roundToInt

/**
 * Main's `ActivitySlider`: a named value with its live reading above the track and [scale] (its ends
 * or its stops) under it. It moves in whole steps of [range] by drag, tap, arrow keys and TalkBack,
 * which reads [valueText].
 */
@Composable
fun ActivitySlider(
    label: String,
    range: SnapRange,
    value: Double,
    valueLabel: String,
    valueText: String,
    onValueChange: (Double) -> Unit,
    modifier: Modifier = Modifier,
    disabled: Boolean = false,
    trackModifier: Modifier = Modifier,
    showsHand: Boolean = false,
    scale: @Composable () -> Unit = {},
) {
    Column(modifier) {
        FlowRow(Modifier.fillMaxWidth().clearAndSetSemantics {}, horizontalArrangement = Arrangement.SpaceBetween) {
            Text(
                label,
                Modifier.padding(end = 12.dp).alignByBaseline(),
                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
            )
            Text(
                valueLabel,
                Modifier.alignByBaseline(),
                style =
                    MaterialTheme.typography.bodyMedium
                        .withTabularFigures()
                        .copy(fontWeight = FontWeight.SemiBold),
            )
        }
        Box(trackModifier) {
            ActivitySliderTrack(
                position = sliderStop(value, range),
                positions = sliderStops(range),
                enabled = !disabled,
                filled = true,
                modifier =
                    Modifier.semantics {
                        contentDescription = label
                        stateDescription = valueText
                    },
                onPositionChange = { onValueChange(sliderValue(it, range)) },
            )
            if (showsHand) {
                val share = sliderStop(value, range).toFloat() / sliderStops(range).coerceAtLeast(1)
                ToolHand(Modifier.align(BiasAlignment(share * 2 - 1, 0f)), HAND_WAY)
            }
        }
        Box(Modifier.clearAndSetSemantics {}) { scale() }
    }
}

/**
 * Material's slider over whole positions, [filled] up to the thumb for an amount or unfilled
 * for a place, with [marks] drawn over the track.
 */
@Composable
internal fun ActivitySliderTrack(
    position: Int,
    positions: Int,
    enabled: Boolean,
    modifier: Modifier,
    onPositionChange: (Int) -> Unit,
    filled: Boolean = false,
    marks: DrawScope.() -> Unit = {},
) {
    val track = if (filled) MaterialTheme.zoonk.faint else MaterialTheme.colorScheme.outline
    val active = if (filled) MaterialTheme.colorScheme.primary else track
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val twoStops = if (positions == 1 && enabled) Modifier.betweenTwoStops(position, rtl, onPositionChange) else Modifier
    val slider =
        remember(positions) {
            SliderState(value = position.toFloat(), steps = (positions - 1).coerceAtLeast(0), trackRange = 0f..positions.toFloat())
        }
    slider.value = position.toFloat()
    val colors =
        SliderDefaults.colors(
            activeTrackColor = active,
            inactiveTrackColor = track,
            disabledThumbColor = SliderDefaults.colors().thumbColor,
            disabledActiveTrackColor = active,
            disabledInactiveTrackColor = track,
        )

    Slider(
        state = slider,
        onValueChange = { onPositionChange(it.roundToInt()) },
        modifier = modifier.fillMaxWidth().then(twoStops),
        enabled = enabled,
        colors = colors,
        track = { state ->
            Box {
                // Material insets interior steps by the corner radius. Round the ends outside its scale.
                SliderDefaults.Track(
                    state,
                    trackCornerSize = 0.dp,
                    modifier = Modifier.clip(CircleShape),
                    enabled = enabled,
                    colors = colors,
                    drawStopIndicator = null,
                    drawTick = { _, _ -> },
                )
                Canvas(Modifier.matchParentSize(), onDraw = marks)
            }
        },
    )
}

/**
 * With two stops Material's slider has no steps, so its keys move a hundredth of the way and
 * TalkBack a twentieth, which round back to the same stop; here each move goes to the other one.
 */
private fun Modifier.betweenTwoStops(
    position: Int,
    rtl: Boolean,
    onPositionChange: (Int) -> Unit,
) = onPreviewKeyEvent { event ->
    val key =
        when {
            !rtl -> event.key
            event.key == Key.DirectionLeft -> Key.DirectionRight
            event.key == Key.DirectionRight -> Key.DirectionLeft
            else -> event.key
        }
    val next = valueAfterKey(key, position.toDouble(), TWO_STOPS)
    if (next != null && event.type == KeyEventType.KeyDown) onPositionChange(next.toInt())
    next != null
}.semantics {
    setProgress { target ->
        onPositionChange(valueToward(target.toDouble(), position.toDouble(), TWO_STOPS).toInt())
        true
    }
}

private val TWO_STOPS = SnapRange(0.0, 1.0, 1.0)

/** Along the track and back. */
private val HAND_WAY = DpOffset(32.dp, 0.dp) to DpOffset(60.dp, 0.dp)
