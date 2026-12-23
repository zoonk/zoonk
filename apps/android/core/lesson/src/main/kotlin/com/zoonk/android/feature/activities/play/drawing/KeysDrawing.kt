package com.zoonk.android.feature.activities.play.drawing

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.activities.music.MusicNotes
import com.zoonk.android.feature.activities.music.MusicNotes.OCTAVE
import com.zoonk.android.feature.activities.music.pianoColors
import com.zoonk.android.feature.activities.play.Position
import kotlin.math.min

/** The stretch of keyboard a part needs: from a C or an F, which start the two groups of keys a learner finds by looking. */
private class KeyWindow(
    played: List<Int>,
) {
    val from = generateSequence(played.min()) { it - 1 }.first { it % OCTAVE in LANDMARKS }
    val to = generateSequence(played.max()) { it + 1 }.first { !MusicNotes.isBlackKey(it) && whites(from, it).size >= FEWEST_WHITES }
    val whites = whites(from, to)
    val blacks = (from..to).filter(MusicNotes::isBlackKey)
    val width = DRAWING_WIDTH / whites.size

    fun xOf(midi: Int): Float {
        val upTo = whites(from, midi).size * width
        return if (MusicNotes.isBlackKey(midi)) upTo else upTo - width / 2
    }

    private fun whites(
        from: Int,
        to: Int,
    ) = (from..to).filterNot(MusicNotes::isBlackKey)

    private companion object {
        const val FEWEST_WHITES = 8
        val LANDMARKS = setOf(0, 5)
    }
}

@Composable
internal fun KeysDrawing(
    position: Position.Keys,
    positions: List<Position.Keys>,
    light: HintLight?,
    nameOf: (Int) -> String,
    modifier: Modifier = Modifier,
) {
    val window = remember(positions) { KeyWindow(positions.flatMap { it.keys }.map { it.midi }) }
    val piano = pianoColors(MaterialTheme.colorScheme)
    val leftHand = stringResource(R.string.activities_play_left_hand)
    val rightHand = stringResource(R.string.activities_play_right_hand)

    InstrumentCanvas(DRAWING_WIDTH, HEIGHT, modifier) {
        val corner = CornerRadius(6f)
        val lit = position.keys.map { it.midi }.filter { light?.isOn(it) == true }

        fun lightKey(
            midi: Int,
            topLeft: Offset,
            size: Size,
            corner: CornerRadius,
        ) {
            if (light != null && midi in lit) shine(light, topLeft, size, corner)
        }

        window.whites.forEachIndexed { index, midi ->
            val topLeft = Offset(index * window.width, 1f)
            val size = Size(window.width, WHITE_HEIGHT)
            drawRoundRect(piano.white, topLeft, size, corner)
            drawRoundRect(piano.whiteBorder, topLeft, size, corner, style = Stroke(1.5f))
            lightKey(midi, topLeft, size, corner)

            if (midi % OCTAVE == 0 && position.keys.none { it.midi == midi }) {
                label(nameOf(midi), Offset(window.xOf(midi), WHITE_HEIGHT - MARK_FROM_END), 14f, piano.label)
            }
            if (midi == MIDDLE_C) drawCircle(piano.label, 4f, Offset(window.xOf(midi), WHITE_HEIGHT - 8))
        }

        val blackWidth = window.width * BLACK_SHARE

        window.blacks.forEach { midi ->
            val topLeft = Offset(window.xOf(midi) - blackWidth / 2, 1f)
            val size = Size(blackWidth, BLACK_HEIGHT)
            val blackCorner = CornerRadius(4f)
            drawRoundRect(piano.black, topLeft, size, blackCorner)
            piano.blackBorder?.let { drawRoundRect(it, topLeft, size, blackCorner, style = Stroke(1.5f)) }
            lightKey(midi, topLeft, size, blackCorner)
        }

        // The key keeps its own shade in the dark, so the mark on it takes the key's opposite.
        position.keys.forEach { key ->
            val isBlack = MusicNotes.isBlackKey(key.midi)
            finger(
                number = key.finger,
                center = Offset(window.xOf(key.midi), (if (isBlack) BLACK_HEIGHT else WHITE_HEIGHT) - MARK_FROM_END),
                radius = min(InstrumentScope.MARK_RADIUS, (if (isBlack) blackWidth else window.width) / 2 - 2),
                mark = if (isBlack) MarkInk(piano.white, piano.black) else MarkInk(piano.black, piano.white),
            )
        }

        val handY = HEIGHT - 12
        if (position.keys.any {
                it.hand == Position.Hand.Left
            }
        ) {
            label(leftHand, Offset(0f, handY), 16f, colors.ink, align = InstrumentScope.AT_START)
        }
        if (position.keys.any { it.hand == Position.Hand.Right }) {
            label(
                rightHand,
                Offset(DRAWING_WIDTH, handY),
                16f,
                colors.ink,
                align = InstrumentScope.AT_END,
            )
        }
    }
}

private const val HEIGHT = 226f
private const val WHITE_HEIGHT = 190f
private const val BLACK_HEIGHT = 112f
private const val BLACK_SHARE = 0.62f
private const val MARK_FROM_END = 32f
private const val MIDDLE_C = 60
