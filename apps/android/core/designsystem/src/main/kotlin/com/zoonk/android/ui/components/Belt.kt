package com.zoonk.android.ui.components

import androidx.annotation.StringRes
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk

enum class Belt(
    @param:StringRes val label: Int,
) {
    White(R.string.belt_white),
    Yellow(R.string.belt_yellow),
    Orange(R.string.belt_orange),
    Green(R.string.belt_green),
    Blue(R.string.belt_blue),
    Purple(R.string.belt_purple),
    Brown(R.string.belt_brown),
    Red(R.string.belt_red),
    Gray(R.string.belt_gray),
    Black(R.string.belt_black),
    ;

    companion object {
        fun fromKey(key: String): Belt? = entries.firstOrNull { it.name.equals(key, ignoreCase = true) }
    }
}

/** The Brain Power a belt starts at (`packages/utils/src/belt-level.ts`). */
val Belt.startBrainPower: Long
    get() =
        when (this) {
            Belt.White -> 0
            Belt.Yellow -> 2_500
            Belt.Orange -> 7_500
            Belt.Green -> 17_500
            Belt.Blue -> 67_500
            Belt.Purple -> 167_500
            Belt.Brown -> 367_500
            Belt.Red -> 767_500
            Belt.Gray -> 1_367_500
            Belt.Black -> 2_167_500
        }

/** Full strength in every scheme: a belt is the learner's identity, not a meaning. */
val Belt.color: Color
    @Composable
    @ReadOnlyComposable
    get() =
        with(MaterialTheme.zoonk) {
            when (this@color) {
                Belt.White -> beltWhite
                Belt.Yellow -> beltYellow
                Belt.Orange -> beltOrange
                Belt.Green -> beltGreen
                Belt.Blue -> beltBlue
                Belt.Purple -> beltPurple
                Belt.Brown -> beltBrown
                Belt.Red -> beltRed
                Belt.Gray -> beltGray
                Belt.Black -> beltBlack
            }
        }

/**
 * The dark middle of a drawn belt, where main shows the belt's levels as white stripes: the same
 * in both themes, as the belt itself is, and red on a black belt.
 */
val Belt.rankBar: Color
    get() = if (this == Belt.Black) RANK_BAR_ON_BLACK else RANK_BAR

/**
 * Main's `Belt`: the belt in its color, knotted once it's earned and folded while it's still ahead,
 * as wide as [modifier] makes it, from a row's mark to a screen's object. White and black keep an
 * outline where the page would swallow them. Decorative: the words beside it name the belt.
 */
@Composable
fun BeltMark(
    belt: Belt,
    modifier: Modifier = Modifier,
    tied: Boolean = true,
) {
    val dark = MaterialTheme.colorScheme.background.luminance() < HALF
    val fill = if (belt == Belt.Black && dark) Color.Black else belt.color
    val outline =
        when {
            belt == Belt.White && !dark -> MaterialTheme.colorScheme.onSurface.copy(alpha = HALF)
            belt == Belt.Black && dark -> Color.White.copy(alpha = HALF)
            else -> null
        }
    val shapes = if (tied) TIED else FOLDED
    val box = if (tied) TIED_BOX else FOLDED_BOX

    Canvas(modifier.aspectRatio(TIED_BOX.width / TIED_BOX.height)) {
        val fit = minOf(size.width / box.width, size.height / box.height)
        translate((size.width - box.width * fit) / 2, (size.height - box.height * fit) / 2) {
            scale(fit, pivot = Offset.Zero) {
                translate(-box.left, -box.top) {
                    outline?.let { color -> shapes.forEach { drawPath(it, color, style = Stroke(OUTLINE.toPx() / fit)) } }
                    shapes.forEach { drawPath(it, fill) }
                }
            }
        }
    }
}

@Composable
fun BeltDot(
    belt: Belt,
    modifier: Modifier = Modifier,
) {
    val color = belt.color
    val edge = MaterialTheme.colorScheme.onSurface.copy(alpha = EDGE_ALPHA)

    Canvas(modifier.size(markSize() * BELT_DOT_SHARE)) {
        val hairline = 1.dp.toPx()
        drawCircle(color)
        drawCircle(edge, radius = (size.minDimension - hairline) / 2, style = Stroke(hairline))
    }
}

/**
 * Read as "Yellow belt, Level 3"; the button around it says where it goes (`onClickLabel`). [inWords] says "Level 3"
 * beside the dot where there's room for it, as main's sidebar does; a phone's bar keeps the number.
 */
@Composable
fun BeltLevel(
    belt: Belt,
    level: Int,
    modifier: Modifier = Modifier,
    inWords: Boolean = false,
) {
    val name = stringResource(belt.label)
    val number = formatNumber(level.toDouble(), currentLocale())
    val description = stringResource(R.string.belt_level_description, name, number)

    Row(
        modifier = modifier.clearAndSetSemantics { contentDescription = description },
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        BeltDot(belt)
        Text(
            text = if (inWords) stringResource(R.string.belt_level_words, number) else number,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelLarge.withTabularFigures(),
        )
    }
}

/**
 * A belt's ten levels, those reached in its color; with [fillsLast] the level just reached fills in
 * after [delayMillis], when the screen celebrates.
 */
@Composable
fun BeltTicks(
    belt: Belt,
    level: Int,
    modifier: Modifier = Modifier,
    fillsLast: Boolean = false,
    delayMillis: Int = 0,
) {
    // A white tick would vanish on the page, so it's ink.
    val color = if (belt == Belt.White) MaterialTheme.colorScheme.onSurface.copy(alpha = WHITE_TICK_ALPHA) else belt.color
    val animates = fillsLast && celebrates()
    val last = remember { Animatable(if (animates) 0f else 1f) }
    LaunchedEffect(animates) {
        if (animates) last.animateTo(1f, tween(ZoonkMotion.BEAT_MILLIS * 2, delayMillis, ZoonkMotion.EaseOut))
    }

    MeterParts(
        parts =
            List(LEVELS_PER_BELT) { index ->
                when {
                    index == level - 1 && fillsLast -> MeterPart(MeterPart.Fill.Solid(color, last.value))
                    index < level -> MeterPart(MeterPart.Fill.Solid(color))
                    else -> MeterPart(MeterPart.Fill.Track)
                }
            },
        modifier = modifier,
    )
}

private fun polygon(vararg points: Float) =
    Path().apply {
        moveTo(points[0], points[1])
        for (i in 2 until points.size step 2) lineTo(points[i], points[i + 1])
        close()
    }

private fun roundRect(
    x: Float,
    y: Float,
    width: Float,
    height: Float,
    radius: Float,
) = Path().apply { addRoundRect(RoundRect(x, y, x + width, y + height, CornerRadius(radius))) }

/** Main's belt shapes and the boxes they're drawn in, so a knotted belt and a folded one stand at one height. */
private val TIED =
    listOf(
        polygon(18.6f, 12.5f, 22.4f, 12.5f, 16.6f, 27.6f, 12.2f, 27.6f),
        polygon(21.6f, 12.5f, 25.4f, 12.5f, 31.8f, 27.6f, 27.4f, 27.6f),
        roundRect(1.5f, 6f, 41f, 8f, 2f),
        roundRect(17f, 3.5f, 10f, 13f, 3f),
    )
private val TIED_BOX = Rect(0f, 0f, 44f, 30f)
private val FOLDED =
    listOf(
        roundRect(5f, 7.5f, 34f, 7f, 2f),
        roundRect(5f, 15.5f, 34f, 7f, 2f),
        roundRect(31f, 7.5f, 8f, 15f, 2f),
    )
private val FOLDED_BOX = Rect(3.5f, 0f, 40.5f, 30f)

/** Main's outline is 2 px at any size (`non-scaling-stroke`), drawn half inside the shape. */
private val OUTLINE = 2.dp
private const val HALF = 0.5f

const val LEVELS_PER_BELT = 10
private const val WHITE_TICK_ALPHA = 0.7f

private const val BELT_DOT_SHARE = 0.45f

/** Enough edge for white on a light page and black on a dark one. */
private const val EDGE_ALPHA = 0.25f

private val RANK_BAR = Color(0xFF0A0A0A)
private val RANK_BAR_ON_BLACK = Color(0xFFC10007)
