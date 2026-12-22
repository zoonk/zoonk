package com.zoonk.android.feature.activities.play.drawing

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import com.zoonk.android.feature.activities.play.PlayHint
import com.zoonk.android.ui.components.pulseAlpha
import com.zoonk.android.ui.theme.animationsOff

/** What help lights up under the place to play. Its [alpha] is read while drawing, so only the light pulses. */
internal class HintLight(
    private val hint: PlayHint,
    private val strength: () -> Float,
) {
    val alpha: Float get() = strength()

    /** One place when help knows which sound is missing, else every place there is. */
    fun isOn(midi: Int): Boolean = hint.midi == null || hint.midi == midi
}

@Composable
internal fun rememberHintLight(hint: PlayHint?): HintLight? {
    if (hint == null) return null
    if (animationsOff()) return remember(hint) { HintLight(hint) { 1f } }

    val pulse = pulseAlpha()
    return remember(hint, pulse) { HintLight(hint) { pulse.value } }
}

/** Under the mark help points at. */
internal fun InstrumentScope.glow(
    light: HintLight,
    center: Offset,
    radius: Float = InstrumentScope.MARK_RADIUS,
    room: Float = HINT_ROOM,
) = drawCircle(colors.hint, radius + room, center, alpha = light.alpha)

/** The same under a bar: a barre, a valve, a rung. */
internal fun InstrumentScope.glow(
    light: HintLight,
    topLeft: Offset,
    size: Size,
    room: Float = HINT_ROOM,
) = drawRoundRect(
    colors.hint,
    topLeft - Offset(room, room),
    Size(size.width + room * 2, size.height + room * 2),
    CornerRadius(room),
    alpha = light.alpha,
)

private const val HINT_ROOM = 14f
