package com.zoonk.android.feature.guide

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.GuideCell
import com.zoonk.api.models.GuideColumn
import com.zoonk.api.models.GuidePartState
import com.zoonk.api.models.GuideTable

/** A small table, drawn by column so a whole column can be the thing to press. */
@Composable
internal fun TableBlock(
    block: GuideTable,
    later: List<GuideTable>,
    taps: BlockTaps,
) {
    val state = taps.stateOf(block.id, block.state)
    val look =
        when (state) {
            GuidePartState.WRONG -> PartLook.wrong()
            GuidePartState.DONE -> PartLook.open()
            else -> PartLook()
        }
    val isDense = block.isCode || block.columns.size > ROOMY_COLUMNS
    val words = if (isDense) MaterialTheme.typography.bodyMedium else MaterialTheme.typography.bodyLarge

    OutlinedCard(Modifier.fillMaxWidth().alpha(state.alpha)) {
        Column(
            Modifier
                .fillMaxWidth()
                .litPart(state)
                .partState(state)
                .guidePart(block.id, taps, look, RoundedCornerShape(ZoonkRadius.xl))
                .named(block.id, taps),
        ) {
            block.title?.let {
                TableWords(
                    it,
                    block.isCode,
                    MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                    Modifier.padding(start = 16.dp, top = 12.dp, end = 16.dp),
                )
            }
            Grid(block, later, taps, words)
        }
    }
}

@Composable
private fun Modifier.named(
    id: String,
    taps: BlockTaps,
): Modifier {
    val name = taps.names[id].takeIf { taps.canTap(id) } ?: return this
    return semantics(mergeDescendants = true) { contentDescription = name }
}

/** Equal columns, each row as tall as its tallest cell, with a frame behind each column that can be pressed whole. */
@Composable
private fun Grid(
    block: GuideTable,
    later: List<GuideTable>,
    taps: BlockTaps,
    words: TextStyle,
) {
    val count = block.columns.size
    val laterCells = remember(later) { later.flatMap { it.rows.flatten() }.groupBy({ it.id }, { it.text }) }
    Layout(
        content = {
            block.columns.forEach { ColumnFrame(it, taps) }
            block.columns.forEachIndexed { index, column -> Heading(column, block, index, words) }
            block.rows.forEach { row ->
                row.take(count).forEachIndexed { index, cell ->
                    val others = laterCells[cell.id].orEmpty().filterNotNull().distinct()
                    Cell(cell, others, block.columns[index], block.isCode, isFirst = index == 0, taps, words)
                }
            }
        },
        modifier = Modifier.fillMaxWidth().padding(6.dp),
    ) { measurables, constraints ->
        val gap = COLUMN_GAP.roundToPx()
        val width = (constraints.maxWidth - gap * (count - 1)) / count
        val rows = measurables.drop(count).chunked(count)
        val heights = rows.map { row -> row.maxOf { it.minIntrinsicHeight(width) } }
        val cells = rows.mapIndexed { index, row -> row.map { it.measure(Constraints.fixed(width, heights[index])) } }
        val height = heights.sum()
        val frames = measurables.take(count).map { it.measure(Constraints.fixed(width, height)) }
        layout(constraints.maxWidth, height) {
            frames.forEachIndexed { at, frame -> frame.placeRelative(at * (width + gap), 0) }
            var y = 0
            cells.forEachIndexed { index, row ->
                row.forEachIndexed { at, cell -> cell.placeRelative(at * (width + gap), y) }
                y += heights[index]
            }
        }
    }
}

@Composable
private fun ColumnFrame(
    column: GuideColumn,
    taps: BlockTaps,
) {
    val state = taps.stateOf(column.id, column.state)
    val look =
        when (state) {
            GuidePartState.DONE -> PartLook.settled()
            GuidePartState.WRONG -> PartLook.wrong()
            GuidePartState.NOW -> PartLook.open()
            else -> PartLook()
        }
    Box(
        Modifier
            .partState(state)
            .guidePart(column.id, taps, look, RoundedCornerShape(ZoonkRadius.lg))
            .named(column.id, taps),
    )
}

private fun GuideTable.isNumeric(column: Int): Boolean =
    column > 0 && rows.isNotEmpty() && rows.all { it.getOrNull(column)?.isNumber == true }

@Composable
private fun Heading(
    column: GuideColumn,
    block: GuideTable,
    index: Int,
    words: TextStyle,
) {
    val isDone = column.state == GuidePartState.DONE
    val colors = MaterialTheme.colorScheme
    val style =
        if (block.isCode) {
            MaterialTheme.typography.labelMedium.copy(
                color = if (isDone) PartLook.settled().ink else colors.onSurfaceVariant,
                fontFamily = MaterialTheme.zoonkType.code.fontFamily,
            )
        } else {
            words.copy(fontWeight = FontWeight.SemiBold)
        }
    Box(
        Modifier.alpha(column.state.alpha).padding(horizontal = 10.dp, vertical = 8.dp),
        contentAlignment = Alignment.BottomStart,
    ) {
        TableWords(column.text, block.isCode, style.alignedFor(block.isNumeric(index)), Modifier.fillMaxWidth())
    }
}

@Composable
private fun Cell(
    cell: GuideCell,
    later: List<String>,
    column: GuideColumn,
    isCode: Boolean,
    isFirst: Boolean,
    taps: BlockTaps,
    words: TextStyle,
) {
    val state = taps.stateOf(cell.id, cell.state)
    val look =
        when (state) {
            GuidePartState.DONE -> PartLook.settled()
            GuidePartState.NOW -> PartLook.open()
            GuidePartState.WRONG -> PartLook.wrong()
            else -> PartLook()
        }
    Box(
        Modifier
            .alpha(state.alpha)
            .litPart(state)
            .partState(state)
            .guidePart(cell.id, taps, look, RoundedCornerShape(ZoonkRadius.md))
            .padding(horizontal = 10.dp, vertical = 8.dp),
    ) {
        val style = words.withTabularFigures().alignedFor(cell.isNumber && !isFirst)
        val isSettled = GuidePartState.DONE in listOf(state, column.state)
        val settled = style.copy(color = PartLook.settled().ink, fontWeight = FontWeight.Medium)
        Room(later, held = { TableWords(it, isCode, settled) }) {
            TableWords(cell.text ?: "", isCode, if (isSettled) settled else style, Modifier.fillMaxWidth())
        }
    }
}

private fun TextStyle.alignedFor(isNumber: Boolean) = copy(textAlign = if (isNumber) TextAlign.End else TextAlign.Start)

@Composable
private fun TableWords(
    text: String,
    isCode: Boolean,
    style: TextStyle,
    modifier: Modifier = Modifier,
) {
    if (isCode || text.isEmpty()) Text(text, modifier, style = style) else RichInlineText(text, modifier, style = style)
}

/** More columns than this need smaller words to fit a phone. */
private const val ROOMY_COLUMNS = 3
private val COLUMN_GAP = 4.dp
