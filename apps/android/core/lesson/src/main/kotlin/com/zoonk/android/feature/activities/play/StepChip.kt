package com.zoonk.android.feature.activities.play

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk

/** What a step of the strip shows: how it went, that it's the one to play, or that it's still to come. */
internal enum class StepState {
    Ahead,
    Now,
    Along,
    Heard,
    Open,
    Hidden,
}

internal fun PlayMark.toState(): StepState =
    when (this) {
        PlayMark.Along -> StepState.Along
        PlayMark.Heard -> StepState.Heard
        PlayMark.Helped, PlayMark.Missed -> StepState.Open
        PlayMark.Rest -> StepState.Hidden
    }

/** Every step of the part being played. The one marked now is always the one named large. */
internal fun PlaySnapshot.stepStates(part: PlayPart): List<StepState> {
    val marks = work.marks[work.part]
    val now = part.sequence.soundedFrom(step)

    return part.sequence.mapIndexed { index, each ->
        when {
            each is PlayStep.Rest -> StepState.Hidden

            // The count comes in over what was played before Play along took over.
            timeline != null && index < timeline.from -> StepState.Hidden

            else -> marks.getOrNull(index)?.toState() ?: if (index == now) StepState.Now else StepState.Ahead
        }
    }
}

internal class StepInk(
    val fill: Color,
    val ink: Color,
    val edge: Color? = null,
)

@Composable
internal fun stepInk(state: StepState): StepInk {
    val colors = MaterialTheme.colorScheme
    return when (state) {
        StepState.Ahead, StepState.Hidden -> StepInk(colors.surfaceContainerHigh, colors.onSurface)
        StepState.Along -> StepInk(colors.surfaceContainerHighest, colors.onSurfaceVariant)
        StepState.Heard -> StepInk(colors.tertiary.copy(alpha = 0.15f), colors.onTertiaryContainer)
        StepState.Open -> StepInk(Color.Transparent, colors.onSurfaceVariant, colors.onSurfaceVariant.copy(alpha = 0.6f))
        StepState.Now -> StepInk(MaterialTheme.zoonk.selectedTint, colors.onSurface, colors.onSurface)
    }
}

/** One step of a strip, as wide as it lasts. */
@Composable
internal fun StepChip(
    name: String,
    state: StepState,
    modifier: Modifier = Modifier,
    style: TextStyle = MaterialTheme.typography.titleLarge,
    radius: Dp = ZoonkRadius.xl,
    /** Keeps the name once it's played, where the strip is read back. */
    showsName: Boolean = false,
    fill: Color? = null,
    /** How far from the middle the name sits, in pixels. */
    nameAt: () -> Int = { 0 },
) {
    val look = stepInk(state)
    val shape = RoundedCornerShape(radius)
    val edge = look.edge

    Box(
        modifier
            .clip(shape)
            .background(fill ?: look.fill)
            .then(
                when {
                    edge == null -> Modifier
                    state == StepState.Open -> Modifier.dashedBorder(2.dp, edge, shape)
                    else -> Modifier.border(2.dp, edge, shape)
                },
            ),
        contentAlignment = Alignment.Center,
    ) {
        if (state == StepState.Heard && !showsName) {
            Icon(
                painterResource(R.drawable.ic_check),
                contentDescription = null,
                modifier =
                    Modifier
                        .offset {
                            IntOffset(nameAt(), 0)
                        }.size(22.dp),
                tint = look.ink,
            )
        } else {
            Text(
                name,
                Modifier.offset { IntOffset(nameAt(), 0) },
                color = look.ink,
                style = style.copy(fontWeight = FontWeight.SemiBold),
                maxLines = 1,
                softWrap = false,
            )
        }
    }
}
