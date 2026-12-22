package com.zoonk.android.feature.activities.play.drawing

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import com.zoonk.android.feature.activities.play.PlayHint
import com.zoonk.android.ui.components.pulseAlpha
import com.zoonk.android.ui.theme.LocalMoreContrast
import com.zoonk.android.ui.theme.animationsOff
import com.zoonk.android.ui.theme.zoonk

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

/** The light's color, and with more contrast its outline: pale in every theme, so the marks on it stay dark. */
internal class HintInk(
    val fill: Color,
    val edge: Color? = null,
)

@Composable
internal fun hintInk(): HintInk = if (LocalMoreContrast.current) STRONG_HINT else HintInk(MaterialTheme.zoonk.warning)

/** Under the mark help points at. */
internal fun InstrumentScope.glow(
    light: HintLight,
    center: Offset,
    radius: Float = InstrumentScope.MARK_RADIUS,
    room: Float = HINT_ROOM,
) = (radius + room).let { shine(light, center - Offset(it, it), Size(it * 2, it * 2), CornerRadius(it)) }

/** The same under a bar: a barre, a valve, a rung. */
internal fun InstrumentScope.glow(
    light: HintLight,
    topLeft: Offset,
    size: Size,
    room: Float = HINT_ROOM,
) = shine(light, topLeft - Offset(room, room), Size(size.width + room * 2, size.height + room * 2), CornerRadius(room))

/** A whole place lit: a key, a string, a tube. */
internal fun InstrumentScope.shine(
    light: HintLight,
    topLeft: Offset,
    size: Size,
    corner: CornerRadius = CornerRadius.Zero,
) {
    drawRoundRect(colors.hint.fill, topLeft, size, corner, alpha = light.alpha)
    colors.hint.edge?.let { drawRoundRect(it, topLeft, size, corner, style = Stroke(HINT_EDGE), alpha = light.alpha) }
}

private const val HINT_ROOM = 14f
private const val HINT_EDGE = 3f

/** Main's amber 300 with an amber 800 line. */
private val STRONG_HINT = HintInk(Color(0xFFFFD230), Color(0xFF973C00))
