package com.zoonk.android.feature.howitworks

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.dropShadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.shadow.Shadow
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.feature.player.drawing.isDark
import com.zoonk.android.ui.components.celebrates
import com.zoonk.android.ui.theme.ZoonkMotion

/*
 * Main sizes every drawing in `em`, so it keeps its shape and scales as one picture with the screen. Here the stage sets a
 * density of its own, in which one em is always 16dp and the learner's text size doesn't count: the words beside the
 * drawing grow, never the drawing.
 */

/** A length of the drawing, in main's `em`. */
internal val Double.em: Dp get() = (this * EM).dp

/** A text of [size] em in the drawing, or in a list written as one; [line] is its line's height, in em. */
@Composable
internal fun drawnText(
    size: Double = 1.0,
    weight: FontWeight = FontWeight.Normal,
    line: Double = size * LINE,
    tracking: Double = TRACKING,
): TextStyle =
    MaterialTheme.typography.bodyLarge.copy(
        fontSize = (size * EM).sp,
        fontWeight = weight,
        letterSpacing = (size * tracking * EM).sp,
        lineHeight = (line * EM).sp,
        // A line shorter than the font's own keeps its size only when trimmed.
        lineHeightStyle =
            LineHeightStyle(
                LineHeightStyle.Alignment.Center,
                if (line < size * FONT_LINE) LineHeightStyle.Trim.Both else LineHeightStyle.Trim.None,
                LineHeightStyle.Mode.Tight,
            ),
    )

/**
 * Main's `Stage`, a moment of studying drawn twice: what a learner knows from elsewhere ([usual]) in the middle, and ours as
 * the [card] their press brings in. What was there stays in sight behind the card, over it on a phone and beside it where
 * there's room, or turns into it ([becomes]). The words beside the drawing say the same, so TalkBack skips it.
 */
@Composable
internal fun Stage(
    card: (@Composable ColumnScope.() -> Unit)?,
    becomes: Boolean = false,
    cardAfterMillis: Int = 0,
    usual: @Composable () -> Unit,
) {
    val window = LocalWindowInfo.current.containerSize
    val density = LocalDensity.current
    val ground = if (isDark()) MaterialTheme.colorScheme.surfaceContainerLow else MaterialTheme.colorScheme.surfaceContainerHigh

    BoxWithConstraints(Modifier.fillMaxWidth().clearAndSetSemantics {}) {
        val em = minOf(EM, maxWidth.value / EMS_ACROSS, with(density) { window.height.toDp() }.value * WINDOW_SHARE)
        val wide = maxWidth.value / em >= WIDE
        val width = maxWidth * (EM / em).toFloat()
        val turn by animateFloatAsState(
            if (card == null) 0f else 1f,
            tween(SETTLE_MILLIS, cardAfterMillis, ZoonkMotion.EaseOut),
            label = "turn",
        )

        CompositionLocalProvider(LocalDensity provides Density(density.density * (em / EM).toFloat(), fontScale = 1f)) {
            Lifted {
                Box(
                    Modifier
                        .fillMaxWidth()
                        .height(22.0.em)
                        .clip(RoundedCornerShape(1.25.em))
                        .background(ground),
                    contentAlignment = Alignment.Center,
                ) {
                    Box(
                        Modifier
                            .wrapContentSize(unbounded = true)
                            .graphicsLayer {
                                compositingStrategy = CompositingStrategy.ModulateAlpha
                                if (becomes) {
                                    alpha = 1 - turn
                                } else {
                                    val end = if (wide) BESIDE_SCALE else BEHIND_SCALE
                                    scaleX = 1 - (1 - end) * turn
                                    scaleY = scaleX
                                    if (wide) {
                                        translationX = (size.width / 2 - width.toPx() / 2 + 1.5.em.toPx()) * turn
                                    } else {
                                        translationY = (size.height / 2 - 9.9.em.toPx()) * turn
                                    }
                                }
                            },
                    ) { usual() }

                    if (card != null) {
                        val place =
                            when {
                                becomes -> {
                                    Modifier.padding(horizontal = 1.0.em).widthIn(max = 23.0.em).fillMaxWidth()
                                }

                                wide -> {
                                    Modifier
                                        .padding(start = width * CARD_START, top = 1.5.em, end = 1.5.em, bottom = 1.5.em)
                                        .fillMaxSize()
                                }

                                else -> {
                                    Modifier.padding(start = 1.0.em, top = 6.4.em, end = 1.0.em, bottom = 1.0.em).fillMaxSize()
                                }
                            }
                        StageCard(place, cardAfterMillis, card)
                    }
                }
            }
        }
    }
}

/** In the dark a card is the lighter surface, so what lies on the stage steps up from it. */
@Composable
private fun Lifted(content: @Composable () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val lifted =
        if (isDark()) {
            val card = colors.surfaceContainerHighest
            colors.copy(
                surfaceContainerLow = card,
                surfaceContainerHigh = colors.onSurface.copy(alpha = INNER_ALPHA).compositeOver(card),
                outlineVariant = colors.onSurface.copy(alpha = EDGE_ALPHA).compositeOver(card),
            )
        } else {
            colors
        }
    MaterialTheme(colorScheme = lifted) {
        CompositionLocalProvider(LocalContentColor provides lifted.onSurface) { ProvideTextStyle(drawnText(), content) }
    }
}

@Composable
private fun StageCard(
    modifier: Modifier,
    afterMillis: Int,
    content: @Composable ColumnScope.() -> Unit,
) {
    val settle by rememberArrival(SETTLE_MILLIS, ZoonkMotion.EaseSpring, afterMillis)
    val shape = RoundedCornerShape(1.1.em)
    Column(
        modifier
            .graphicsLayer {
                compositingStrategy = CompositingStrategy.ModulateAlpha
                alpha = settle.coerceIn(0f, 1f)
                scaleX = SETTLE_FROM + (1 - SETTLE_FROM) * settle
                scaleY = scaleX
            }.lying(shape, Shadow(2.0.em, if (isDark()) DarkCardShadow else CardShadow, offset = DpOffset(0.dp, 0.5.em)))
            .clip(shape),
        verticalArrangement = Arrangement.Center,
        content = content,
    )
}

/** From 0 to 1 as the learner's press lays the card down; one they come back to, or with motion off, is there already. */
@Composable
internal fun rememberArrival(
    millis: Int,
    easing: Easing,
    delayMillis: Int = 0,
): State<Float> {
    val plays = celebrates()
    val arrival = remember { Animatable(if (plays) 0f else 1f) }
    LaunchedEffect(Unit) { arrival.animateTo(1f, tween(millis, delayMillis, easing)) }
    return arrival.asState()
}

@Composable
internal fun Modifier.looseCard(shape: Shape = RoundedCornerShape(1.1.em)): Modifier =
    lying(shape, Shadow(1.0.em, LooseShadow, offset = DpOffset(0.dp, 0.3.em)))

/** Something loose half gone. Its shadow fades with it, where `Modifier.alpha` would cut it off at the card's edges. */
internal fun Modifier.faded(left: Float): Modifier =
    graphicsLayer {
        compositingStrategy = CompositingStrategy.ModulateAlpha
        alpha = left
    }

@Composable
private fun Modifier.lying(
    shape: Shape,
    shadow: Shadow,
): Modifier = dropShadow(shape, shadow).background(MaterialTheme.colorScheme.surfaceContainerLow, shape)

@Composable
internal fun TextLine(
    share: Float,
    alpha: Float = TEXT_ALPHA,
    height: Dp = 0.5.em,
    color: Color = MaterialTheme.colorScheme.onSurface,
) {
    Box(Modifier.fillMaxWidth(share).height(height).background(color.copy(alpha = alpha), CircleShape))
}

@Composable
internal fun PlaceDot(next: Boolean) {
    val success = MaterialTheme.colorScheme.tertiary
    val ahead = MaterialTheme.colorScheme.onSurface.copy(alpha = AHEAD_ALPHA)
    Box(
        Modifier.size(0.55.em).drawBehind {
            if (next) drawCircle(success.copy(alpha = HALO_ALPHA), size.minDimension / 2 + 0.22.em.toPx())
            drawCircle(if (next) success else ahead)
        },
    )
}

private const val EM = 16.0
private const val LINE = 1.5
private const val FONT_LINE = 1.3

private const val TRACKING = -0.006

/** Main's `min(1rem, 4.5vw, 1.9dvh)`: a phone's column is about this many of them wide. */
private const val EMS_ACROSS = 20.0
private const val WINDOW_SHARE = 0.019

private const val WIDE = 34.0
private const val CARD_START = 0.47f
private const val BEHIND_SCALE = 0.94f
private const val BESIDE_SCALE = 0.9f

internal const val SETTLE_MILLIS = 650
private const val SETTLE_FROM = 0.94f
private const val TEXT_ALPHA = 0.15f
private const val AHEAD_ALPHA = 0.2f
private const val HALO_ALPHA = 0.25f
private const val INNER_ALPHA = 0.1f
private const val EDGE_ALPHA = 0.09f
private val CardShadow = Color(0x24000000)
private val DarkCardShadow = Color(0x66000000)
private val LooseShadow = Color(0x1A000000)
