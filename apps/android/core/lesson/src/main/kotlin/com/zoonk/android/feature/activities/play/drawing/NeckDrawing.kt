package com.zoonk.android.feature.activities.play.drawing

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import com.zoonk.android.feature.activities.music.MusicLabels
import com.zoonk.android.feature.activities.play.PlaySet
import com.zoonk.android.feature.activities.play.Position
import kotlin.math.abs
import kotlin.math.min

@Composable
internal fun NeckDrawing(
    drawing: PlaySet.Drawing.Neck,
    position: Position.Neck,
    positions: List<Position.Neck>,
    labels: MusicLabels,
    light: HintLight?,
    isFlipped: Boolean,
    modifier: Modifier = Modifier,
) {
    val layout = remember(drawing, positions, isFlipped) { NeckLayout(drawing.hasFrets, isFlipped, positions, drawing.strings.size) }
    val names = remember(drawing, labels) { stringLabels(drawing, labels) }
    val widths = remember(drawing) { stringWidths(drawing.strings) }
    val presses = position.strings
    val isChord = presses.count { it != null } > 1
    val barres = barresOf(presses)

    InstrumentCanvas(DRAWING_WIDTH, layout.height, modifier) {
        fun isLit(press: Position.Press?) = press != null && light?.isOn(press.midi) == true

        fun inkOf(press: Position.Press?) = colors.markOn(isLit(press))

        board(layout)
        light?.let { neckLight(it, layout, presses, barres, widths) }

        names.forEachIndexed { string, name ->
            val press = presses.getOrNull(string)
            val y = layout.yOf(string)
            val line = if (press != null && !isChord) inkOf(press).ink else colors.quiet.copy(alpha = 0.6f)

            drawLine(line, Offset(layout.nutX, y), Offset(layout.endX, y), widths[string])
            label(name, Offset(layout.labelX, y), LABEL_SIZE, if (press == null) colors.quiet else colors.ink)

            when {
                press?.fret == 0 -> openString(Offset(layout.openX, y), isChord, inkOf(press).ink)
                press == null && isChord -> silentString(Offset(layout.openX, y))
            }
        }

        barres.forEach { barre -> barre(barre, layout, colors.markOn(presses.any { barre.holds(it) && isLit(it) })) }

        presses.forEachIndexed { string, press ->
            if (press != null && press.fret > 0 && barres.none { it.finger == press.finger }) {
                finger(press.finger, Offset(layout.xOf(press.fret), layout.yOf(string)), mark = inkOf(press))
            }
        }
    }
}

/** Each place to press or leave open, a barre whole, and for a lone note its string too. */
private fun InstrumentScope.neckLight(
    light: HintLight,
    layout: NeckLayout,
    presses: List<Position.Press?>,
    barres: List<Barre>,
    widths: List<Float>,
) {
    val isChord = presses.count { it != null } > 1
    val lit = presses.withIndex().filter { (_, press) -> press != null && light.isOn(press.midi) }

    lit.forEach { (string, press) ->
        val y = layout.yOf(string)

        if (!isChord) {
            val height = widths[string] + STRING_ROOM
            shine(light, Offset(min(layout.nutX, layout.endX), y - height / 2), Size(abs(layout.endX - layout.nutX), height))
        }

        when {
            press?.fret == 0 -> glow(light, Offset(layout.openX, y), OPEN_LIGHT, room = 0f)
            press != null && barres.none { it.holds(press) } -> glow(light, Offset(layout.xOf(press.fret), y))
        }
    }

    barres.filter { barre -> lit.any { (_, press) -> barre.holds(press) } }.forEach { barre ->
        val finger = InstrumentScope.MARK_RADIUS
        val high = layout.yOf(barre.high)
        glow(
            light,
            Offset(layout.xOf(barre.fret) - finger, high - finger),
            Size(finger * 2, layout.yOf(barre.low) - high + finger * 2),
        )
    }
}

private fun InstrumentScope.board(layout: NeckLayout) {
    val line = colors.ink.copy(alpha = 0.15f)
    val isAtNut = layout.firstFret == 1

    layout.guides.forEach { x ->
        if (layout.hasFrets) {
            drawLine(line, Offset(x, layout.top), Offset(x, layout.bottom), FRET_WIDTH)
        } else {
            drawLine(line, Offset(x, layout.top), Offset(x, layout.bottom), TAPE_WIDTH, StrokeCap.Round, TAPE_DOTS)
        }
    }

    drawLine(
        if (isAtNut) colors.ink.copy(alpha = 0.7f) else line,
        Offset(layout.nutX, layout.top),
        Offset(layout.nutX, layout.bottom),
        if (isAtNut) NUT_WIDTH else FRET_WIDTH,
        StrokeCap.Square,
    )

    if (!isAtNut) {
        label(
            "${layout.firstFret}",
            Offset(layout.xOf(layout.firstFret), layout.height - LABEL_SIZE / 2 - 4),
            LABEL_SIZE,
            colors.quiet,
        )
    }
}

private fun InstrumentScope.openString(
    center: Offset,
    isChord: Boolean,
    ink: Color,
) = drawCircle(ink, if (isChord) CHORD_OPEN else LONE_OPEN, center, style = Stroke(if (isChord) 3f else 6f))

private fun InstrumentScope.silentString(center: Offset) {
    listOf(1f, -1f).forEach { slope ->
        drawLine(
            colors.quiet,
            Offset(center.x - CROSS, center.y - CROSS * slope),
            Offset(center.x + CROSS, center.y + CROSS * slope),
            3f,
            StrokeCap.Round,
        )
    }
}

private class Barre(
    val finger: Int,
    val fret: Int,
    val low: Int,
    val high: Int,
) {
    fun holds(press: Position.Press?): Boolean = press?.finger == finger
}

/** One finger across several strings. */
private fun barresOf(presses: List<Position.Press?>): List<Barre> =
    presses.mapNotNull { it?.finger }.distinct().mapNotNull { finger ->
        val under = presses.indices.filter { presses[it]?.finger == finger }
        val fret = presses[under.first()]?.fret ?: 0
        if (under.size > 1) Barre(finger, fret, under.first(), under.last()) else null
    }

private fun InstrumentScope.barre(
    barre: Barre,
    layout: NeckLayout,
    mark: MarkInk,
) {
    val x = layout.xOf(barre.fret)
    val low = layout.yOf(barre.low)
    val high = layout.yOf(barre.high)
    drawLine(mark.ink, Offset(x, low), Offset(x, high), InstrumentScope.MARK_RADIUS * 2, StrokeCap.Round)
    finger(barre.finger, Offset(x, (low + high) / 2), mark = mark)
}

private const val FRET_WIDTH = 3f
private const val TAPE_WIDTH = 4f
private const val NUT_WIDTH = 7f
private const val CHORD_OPEN = 11f
private const val LONE_OPEN = 15f

/** Stops short of the string's name. */
private const val OPEN_LIGHT = 25f
private const val CROSS = 6f
private const val LABEL_SIZE = 16f
private const val STRING_ROOM = 14f
private val TAPE_DOTS = PathEffect.dashPathEffect(floatArrayOf(1f, 9f))
