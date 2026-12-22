package com.zoonk.android.feature.activities.play.drawing

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.zoonk.android.feature.activities.music.MusicLabels
import com.zoonk.android.feature.activities.music.MusicNotes
import com.zoonk.android.feature.activities.music.rememberMusicLabels
import com.zoonk.android.feature.activities.play.PlaySet
import com.zoonk.android.feature.activities.play.Position
import com.zoonk.android.ui.theme.Geist
import com.zoonk.android.ui.theme.zoonk

/** Every drawing is this wide in its own units, so a mark or a number is one size whichever instrument it's on. */
internal const val DRAWING_WIDTH = 360f

internal class DrawingInk(
    val ink: Color,
    val ground: Color,
    val quiet: Color,
    val hint: Color,
)

/**
 * Where the hands go, on the instrument itself: main's `InstrumentPosition`. A singer's is the line they sing on, drawn by the
 * set. It has no semantics: the screen says the same in words ([rememberPositionWords]).
 */
@Composable
internal fun InstrumentPosition(
    drawing: PlaySet.Drawing,
    position: Position,
    modifier: Modifier = Modifier,
    /** Everything the part plays, so the drawing stays still while the hands move. */
    positions: List<Position> = listOf(position),
    /** The sound help points at. */
    hint: Int? = null,
    /** For a learner who holds the neck in the right hand. */
    isFlipped: Boolean = false,
) {
    val labels = rememberMusicLabels()

    when {
        drawing is PlaySet.Drawing.Neck && position is Position.Neck -> {
            NeckDrawing(drawing, position, positions.filterIsInstance<Position.Neck>(), labels, hint, isFlipped, modifier)
        }

        position is Position.Keys -> {
            KeysDrawing(
                position,
                positions.filterIsInstance<Position.Keys>(),
                hint,
                { labels.display(MusicNotes.midiToNote(it)) },
                modifier,
            )
        }

        drawing is PlaySet.Drawing.Valves && position is Position.Valves -> {
            ValvesDrawing(drawing.count, position, modifier)
        }

        drawing is PlaySet.Drawing.Slide && position is Position.Slide -> {
            SlideDrawing(drawing.positions, position, modifier)
        }

        drawing is PlaySet.Drawing.Holes && position is Position.Holes -> {
            HolesDrawing(drawing.holes, position, modifier)
        }
    }
}

/** A canvas in the drawing's own units, as large as its room allows. */
@Composable
internal fun InstrumentCanvas(
    width: Float,
    height: Float,
    modifier: Modifier = Modifier,
    draw: InstrumentScope.() -> Unit,
) {
    val measurer = rememberTextMeasurer()
    val ink =
        DrawingInk(
            ink = MaterialTheme.colorScheme.onSurface,
            ground = MaterialTheme.colorScheme.surface,
            quiet = MaterialTheme.colorScheme.onSurfaceVariant,
            hint = MaterialTheme.zoonk.warning,
        )

    Canvas(modifier.aspectRatio(width / height).clearAndSetSemantics {}) {
        withTransform({ scale(size.width / width, size.width / width, Offset.Zero) }) {
            InstrumentScope(this, measurer, ink).draw()
        }
    }
}

/** Draws in a drawing's own units, its text with it: a number on a finger is part of the picture, not a word that wraps. */
internal class InstrumentScope(
    private val scope: DrawScope,
    private val measurer: TextMeasurer,
    val colors: DrawingInk,
) : DrawScope by scope {
    fun label(
        text: String,
        center: Offset,
        size: Float,
        color: Color,
        weight: FontWeight = FontWeight.Medium,
        align: Float = CENTERED,
    ) {
        val layout =
            measurer.measure(
                text,
                androidx.compose.ui.text.TextStyle(
                    fontFamily = Geist,
                    fontSize = size.sp,
                    fontWeight = weight,
                    letterSpacing = 0.em,
                ),
                density = Density(1f),
                layoutDirection = LayoutDirection.Ltr,
                softWrap = false,
            )
        drawText(layout, color, Offset(center.x - layout.size.width * align, center.y - layout.size.height / 2f))
    }

    /** A finger down, with its number. */
    fun finger(
        number: Int?,
        center: Offset,
        radius: Float = MARK_RADIUS,
        isHinted: Boolean = false,
        ink: Color = colors.ink,
        ground: Color = colors.ground,
    ) {
        drawCircle(ink, radius, center)
        number?.let { label("$it", center, NUMBER_SIZE, ground, FontWeight.SemiBold) }
        if (isHinted) hintRing(center, radius)
    }

    /** Rings what help points at. */
    fun hintRing(
        center: Offset,
        radius: Float,
    ) = drawCircle(colors.hint, radius + HINT_GAP, center, style = Stroke(HINT_WIDTH))

    companion object {
        const val MARK_RADIUS = 19f
        const val NUMBER_SIZE = 21f
        const val AT_START = 0f
        const val CENTERED = 0.5f
        const val AT_END = 1f
        private const val HINT_GAP = 6f
        private const val HINT_WIDTH = 5f
    }
}

internal fun stringLabels(
    drawing: PlaySet.Drawing.Neck,
    labels: MusicLabels,
): List<String> = drawing.strings.map { labels.stringName(it.written) }
