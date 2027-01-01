package com.zoonk.android.feature.player.steps

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.absoluteOffset
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.AbsoluteAlignment
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.ExplanationStepContent
import com.zoonk.android.feature.player.model.PictureArea
import com.zoonk.android.feature.player.model.StepImage
import com.zoonk.android.ui.components.FramedPicture
import com.zoonk.android.ui.components.PictureShape
import com.zoonk.android.ui.components.ProductPictureBox
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.animationsOff
import com.zoonk.android.ui.theme.zoonk
import kotlinx.coroutines.delay

val ExplanationStepContent.pictureFrame: PictureArea
    get() =
        frame?.let { PictureArea(it.x.toFloat(), it.y.toFloat(), it.width.toFloat(), it.height.toFloat()) } ?: PictureArea.Whole

val ExplanationStepContent.pictureRing: PictureArea?
    get() = ring?.let { PictureArea(it.x.toFloat(), it.y.toFloat(), it.width.toFloat(), it.height.toFloat()) }

private val StepImage.ratio: Float
    get() {
        val (wide, tall) = (width ?: 0) to (height ?: 0)
        return if (wide > 0 && tall > 0) wide.toFloat() / tall else PictureShape.Landscape.ratio
    }

/** The part of it a screen shows, as its width over its height. */
fun StepImage.shownRatio(content: ExplanationStepContent?): Float = (content?.pictureFrame ?: PictureArea.Whole).ratioIn(ratio)

/** Its ring is the real button, which goes on with the lesson. With no [onPress] it only says where to look. */
@Composable
fun ProductPicture(
    image: StepImage,
    content: ExplanationStepContent?,
    onPress: (() -> Unit)?,
    modifier: Modifier = Modifier,
    video: PictureVideo? = null,
) {
    val frame = content?.pictureFrame ?: PictureArea.Whole
    var failed by remember(image.url) { mutableStateOf(false) }

    ProductPictureBox(image.shownRatio(content), modifier) {
        FramedPicture(image.url, image.alt.takeUnless { failed }, frame, Modifier.fillMaxSize()) { failed = true }
        if (failed) {
            Text(
                image.alt,
                Modifier.align(Alignment.Center).padding(16.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
                textAlign = TextAlign.Center,
            )
        }
        image.clip?.let { ProductClip(it, frame, Modifier.fillMaxSize()) }
        val ring = content?.pictureRing?.within(frame)
        ring?.let { Ring(it, ringName(content.text), onPress) }
        video?.let { WatchVideo(it, isAtLeft = ring?.isInCorner == true) }
    }
}

/** Under the play button in a picture's bottom right corner, with the ring around it (main's `pickCorner`). */
private val PictureArea.isInCorner get() = x + width > 1 - CORNER_WIDTH && y + height > 1 - CORNER_HEIGHT

private const val CORNER_WIDTH = 0.24f
private const val CORNER_HEIGHT = 0.34f

/** What the screen's words call the ringed control: they set its name in bold. */
internal fun ringName(text: String): String? = BOLD.find(text)?.groupValues?.get(1)

private val BOLD = Regex("\\*\\*([^*]+)\\*\\*")

@Composable
private fun Ring(
    place: PictureArea,
    name: String?,
    onPress: (() -> Unit)?,
) = BoxWithConstraints(Modifier.fillMaxSize()) {
    val label = name ?: stringResource(R.string.player_press_here)
    val haptics = LocalHapticFeedback.current
    val width = (maxWidth * place.width).coerceAtLeast(SMALLEST_RING)
    val height = (maxHeight * place.height).coerceAtLeast(SMALLEST_RING)
    val touchWidth = width.coerceAtLeast(TOUCH)
    val touchHeight = height.coerceAtLeast(TOUCH)

    Box(
        Modifier
            .align(AbsoluteAlignment.TopLeft)
            .absoluteOffset(
                maxWidth * (place.x + place.width / 2) - touchWidth / 2,
                maxHeight * (place.y + place.height / 2) - touchHeight / 2,
            ).size(touchWidth, touchHeight),
        contentAlignment = Alignment.Center,
    ) {
        Box(Modifier.size(width, height).ring(isStill = onPress == null))
        if (onPress == null) return@Box
        Box(
            Modifier
                .fillMaxSize()
                .clip(RoundedCornerShape(ZoonkRadius.lg))
                .clickable(role = Role.Button) {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    onPress()
                }.semantics { contentDescription = label },
        )
    }
}

/**
 * Main's `product-ring`: a line with a light edge on both sides, since it lies on any picture, a dark app or a photo of a
 * workbench. A line so thin that what's around stays readable goes out from it three times, then leaves it alone.
 */
@Composable
private fun Modifier.ring(isStill: Boolean): Modifier {
    val accent = MaterialTheme.zoonk.vizAccent
    val edge = MaterialTheme.colorScheme.background
    val rests = isStill || animationsOff()
    val grown = remember { Animatable(0f) }

    LaunchedEffect(rests) {
        if (rests) return@LaunchedEffect
        delay(ZoonkMotion.BEAT_MILLIS.toLong())
        repeat(PULSES) {
            grown.snapTo(0f)
            grown.animateTo(1f, tween(PULSE_MILLIS, easing = ZoonkMotion.EaseOut))
        }
    }

    return drawBehind {
        if (grown.value > 0f) {
            line(accent.copy(alpha = accent.alpha * PULSE_SHARE * (1f - grown.value)), PULSE, outside = PULSE_REACH * grown.value)
        }
        line(edge, EDGE, outside = EDGE / 2)
        line(accent, LINE, outside = -LINE / 2)
        line(edge, INNER_EDGE, outside = -LINE - INNER_EDGE / 2)
    }
}

private fun DrawScope.line(
    color: Color,
    width: Dp,
    outside: Dp,
) {
    val out = outside.toPx()
    val size = Size(size.width + out * 2, size.height + out * 2)
    if (size.minDimension <= 0f) return
    val corner = CornerRadius((ZoonkRadius.lg.toPx() + out).coerceAtLeast(0f))
    drawRoundRect(color, Offset(-out, -out), size, corner, style = Stroke(width.toPx()))
}

private val TOUCH = 48.dp

/** Large enough that a ring goes around the smallest icon instead of over it. */
private val SMALLEST_RING = 36.dp
private val LINE = 3.dp
private val EDGE = 2.dp
private val INNER_EDGE = 1.dp
private val PULSE = 2.dp
private val PULSE_REACH = 12.dp
private const val PULSE_SHARE = 0.8f
private const val PULSES = 3
private const val PULSE_MILLIS = 1800
