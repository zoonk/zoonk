package com.zoonk.android.feature.activities.play.drawing

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import com.zoonk.android.feature.activities.music.MusicLabels
import com.zoonk.android.feature.activities.play.PlaySet
import com.zoonk.android.feature.activities.play.Position

@Composable
internal fun NeckDrawing(
    drawing: PlaySet.Drawing.Neck,
    position: Position.Neck,
    positions: List<Position.Neck>,
    labels: MusicLabels,
    hint: Int?,
    isFlipped: Boolean,
    modifier: Modifier = Modifier,
) {
    val layout = remember(drawing, positions, isFlipped) { NeckLayout(drawing.hasFrets, isFlipped, positions, drawing.strings.size) }
    val names = remember(drawing, labels) { stringLabels(drawing, labels) }
    val presses = position.strings
    val isChord = presses.count { it != null } > 1

    InstrumentCanvas(DRAWING_WIDTH, layout.height, modifier) {
        board(layout)

        drawing.strings.forEachIndexed { string, open ->
            val press = presses.getOrNull(string)
            val y = layout.yOf(string)
            val line = if (press != null && !isChord) colors.ink else colors.quiet.copy(alpha = 0.6f)

            drawLine(line, Offset(layout.nutX, y), Offset(layout.endX, y), thickness(open.midi))
            label(names[string], Offset(layout.labelX, y), LABEL_SIZE, if (press == null) colors.quiet else colors.ink)

            when {
                press?.fret == 0 -> openString(Offset(layout.openX, y), isChord, isHinted = press.midi == hint)
                press == null && isChord -> silentString(Offset(layout.openX, y))
            }
        }

        val barres = barresOf(presses)
        barres.forEach { barre(it, layout) }

        presses.forEachIndexed { string, press ->
            if (press != null && press.fret > 0 && barres.none { it.finger == press.finger }) {
                finger(press.finger, Offset(layout.xOf(press.fret), layout.yOf(string)), isHinted = press.midi == hint)
            }
        }
    }
}

/** Low strings are the thick ones, which says which way round the neck is drawn. */
private fun thickness(midi: Int): Float {
    val share = (THINNEST_MIDI - midi) / (THINNEST_MIDI - THICKEST_MIDI)
    return THINNEST + share.coerceIn(0f, 1f) * (THICKEST - THINNEST)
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
    isHinted: Boolean,
) {
    val radius = if (isChord) CHORD_OPEN else LONE_OPEN
    drawCircle(colors.ink, radius, center, style = Stroke(if (isChord) 3f else 6f))
    if (isHinted) hintRing(center, radius)
}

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
)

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
) {
    val x = layout.xOf(barre.fret)
    val low = layout.yOf(barre.low)
    val high = layout.yOf(barre.high)
    drawLine(colors.ink, Offset(x, low), Offset(x, high), InstrumentScope.MARK_RADIUS * 2, StrokeCap.Round)
    finger(barre.finger, Offset(x, (low + high) / 2))
}

private const val FRET_WIDTH = 3f
private const val TAPE_WIDTH = 4f
private const val NUT_WIDTH = 7f
private const val CHORD_OPEN = 11f
private const val LONE_OPEN = 15f
private const val CROSS = 6f
private const val LABEL_SIZE = 16f
private const val THICKEST_MIDI = 28f
private const val THICKEST = 4.5f
private const val THINNEST_MIDI = 76f
private const val THINNEST = 1.25f
private val TAPE_DOTS = PathEffect.dashPathEffect(floatArrayOf(1f, 9f))
