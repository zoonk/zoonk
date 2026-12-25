package com.zoonk.android.feature.guide

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.GuidePartState

/** The parts of a drawing the learner can press now, by their ids. */
@Immutable
internal class BlockTaps(
    /** What a screen reader calls each part. */
    val names: Map<String, String> = emptyMap(),
    /** Pressed already, and right. */
    val found: List<String> = emptyList(),
    /** The last press, when it didn't fit. */
    val wrong: String? = null,
    /** The turn waits for one. */
    val isLive: Boolean = false,
    val isNudged: Boolean = false,
    val presses: Int = 0,
    val onTap: (String) -> Unit = {},
) {
    fun canTap(id: String): Boolean = isLive && id in names && id !in found

    fun stateOf(
        id: String,
        state: GuidePartState,
    ): GuidePartState =
        when {
            wrong == id -> GuidePartState.WRONG
            state == GuidePartState.PLAIN && id in found -> GuidePartState.DONE
            else -> state
        }
}

/** Keeps what a press lit in sight, over a bar that grows taller with the verdict. */
internal val LocalLitPart = staticCompositionLocalOf<BringIntoViewRequester?> { null }

@Composable
internal fun Modifier.litPart(state: GuidePartState): Modifier {
    val requester = LocalLitPart.current
    return if (state == GuidePartState.NOW && requester != null) bringIntoViewRequester(requester) else this
}

/** A part stands out by its fill, its line and, for a screen reader, its state in words. */
@Composable
internal fun Modifier.partState(state: GuidePartState): Modifier {
    val words =
        when (state) {
            GuidePartState.DONE -> stringResource(R.string.questions_right)
            GuidePartState.WRONG -> stringResource(R.string.questions_wrong)
            else -> return this
        }
    return semantics { stateDescription = words }
}

/** What can be pressed swells once when nothing has been pressed for a while. */
@Composable
internal fun Modifier.nudged(isNudged: Boolean): Modifier {
    val scale = remember { Animatable(1f) }
    LaunchedEffect(isNudged) {
        if (!isNudged) return@LaunchedEffect
        scale.animateTo(NUDGE_SCALE, tween(ZoonkMotion.BASE_MILLIS, easing = ZoonkMotion.EaseOut))
        scale.animateTo(1f, tween(ZoonkMotion.BASE_MILLIS, easing = ZoonkMotion.EaseOut))
    }
    return graphicsLayer {
        scaleX = scale.value
        scaleY = scale.value
    }
}

private const val NUDGE_SCALE = 1.04f

/** A part that can be pressed wears the ink's line, and its own state's otherwise. */
@Composable
internal fun Modifier.guidePart(
    id: String,
    taps: BlockTaps,
    look: PartLook,
    shape: Shape = RectangleShape,
): Modifier {
    val canTap = taps.canTap(id)
    val line =
        when {
            !canTap -> look.line
            taps.wrong == id -> MaterialTheme.zoonk.destructive
            else -> PartLook.pressable().line
        }
    return nudged(canTap && taps.isNudged)
        .clip(shape)
        .background(look.fill, shape)
        .then(if (line == Color.Transparent) Modifier else Modifier.border(PART_LINE, line, shape))
        .then(if (canTap) Modifier.clickable(role = Role.Button) { taps.onTap(id) } else Modifier)
}

internal val PART_LINE = 1.5.dp
