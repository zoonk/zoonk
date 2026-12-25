package com.zoonk.schools.room

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import com.zoonk.schools.R
import com.zoonk.schools.paper.Box
import com.zoonk.schools.paper.CARD_CUT
import com.zoonk.schools.paper.CardAnswer
import com.zoonk.schools.paper.cardInk

private const val EXAMPLE = 7

/** The card and the room its thumbs take around it, in shares of the card's side. */
private const val WIDE = 1.16f
private const val TALL = 1.24f
private const val THUMB = 0.13f

/** A real card held by its lower corners, turned so each letter is up once: the side that's up is the answer. */
@Composable
internal fun HoldCard() {
    val label = stringResource(R.string.school_room_hold)
    val ink = remember { cardInk(EXAMPLE) }
    val colors = MaterialTheme.colorScheme
    Row(Modifier.widthIn(max = 420.dp).clearAndSetSemantics { contentDescription = label }, Arrangement.spacedBy(12.dp)) {
        CardAnswer.entries.forEach { answer ->
            Column(Modifier.weight(1f), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
                Text(answer.name, style = MaterialTheme.typography.titleMedium)
                Canvas(Modifier.fillMaxWidth().aspectRatio(WIDE / TALL)) {
                    val side = size.width / WIDE
                    translate(side * 0.08f, side * 0.04f) {
                        rotate(-90f * answer.ordinal, Offset(side / 2, side / 2)) { card(ink, side, colors.outlineVariant) }
                        listOf(0.04f, 0.96f).forEach { thumb(it * side, side, colors.onSurfaceVariant, colors.surface) }
                    }
                }
            }
        }
    }
}

private fun DrawScope.card(
    ink: List<Box>,
    side: Float,
    edge: Color,
) {
    val cut = side * CARD_CUT.toFloat()
    val shape =
        Path().apply {
            moveTo(cut, 0f)
            lineTo(side, 0f)
            lineTo(side, side)
            lineTo(0f, side)
            lineTo(0f, cut)
            close()
        }
    drawPath(shape, Color.White)
    drawPath(shape, edge, style = Stroke(1.dp.toPx()))
    // A hair wider than its cell, so no line shows between two.
    ink.forEach {
        val at = Offset(it.x.toFloat() * side, it.y.toFloat() * side)
        drawRect(Color.Black, at, Size(it.width.toFloat() * side + 0.5f, it.height.toFloat() * side + 0.5f))
    }
}

private fun DrawScope.thumb(
    middle: Float,
    side: Float,
    fill: Color,
    edge: Color,
) {
    val at = Offset(middle - side * THUMB / 2, side * 0.86f)
    val size = Size(side * THUMB, side * 0.3f)
    val round = CornerRadius(side * THUMB / 2)
    drawRoundRect(fill, at, size, round)
    drawRoundRect(edge, at, size, round, Stroke(1.dp.toPx()))
}
