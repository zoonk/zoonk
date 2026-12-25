package com.zoonk.android.feature.guide

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.fadingHorizontalScroll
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
                    Modifier.fillMaxWidth().background(bandColor()).padding(start = CELL_EDGE, top = 10.dp, end = CELL_EDGE),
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

/** A lesson table's band behind its headings. */
@Composable
private fun bandColor(): Color = MaterialTheme.colorScheme.surfaceContainerHigh

/**
 * A lesson's table, with a frame behind each column that can be pressed whole. Columns are equal while their longest words
 * fit. When large text makes them wider than the frame, the table scrolls sideways and opens on the space being
 * asked or just filled.
 */
@Composable
private fun Grid(
    block: GuideTable,
    later: List<GuideTable>,
    taps: BlockTaps,
    words: TextStyle,
) {
    val count = block.columns.size
    val laterCells = remember(later) { later.flatMap { it.rows.flatten() }.groupBy({ it.id }, { it.text }) }
    val asked =
        remember(block) {
            block.rows.firstNotNullOfOrNull { row ->
                val at =
                    row.indexOfFirst {
                        it.state == GuidePartState.NOW || (it.state == GuidePartState.DONE && !it.text.isNullOrEmpty())
                    }
                at.takeIf { it >= 0 }
            }
        }
    val scroll = rememberScrollState()
    var askedEnd by remember { mutableIntStateOf(0) }
    var isWider by remember { mutableStateOf(false) }

    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val room = constraints.maxWidth
        LaunchedEffect(askedEnd, room) { if (askedEnd > room) scroll.scrollTo(askedEnd - room) }
        Box(if (isWider) Modifier.fadingHorizontalScroll(scroll) else Modifier) {
            Layout(
                contents =
                    listOf(
                        { Box(Modifier.background(bandColor())) },
                        { block.columns.forEach { ColumnFrame(it, taps) } },
                        { repeat(block.rows.size) { HorizontalDivider() } },
                        {
                            block.columns.forEachIndexed { index, column -> Heading(column, block, index, words) }
                            block.rows.forEach { row ->
                                row.take(count).forEachIndexed { index, cell ->
                                    val others = laterCells[cell.id].orEmpty().filterNotNull().distinct()
                                    Cell(cell, others, block.columns[index], block.isCode, isFirst = index == 0, taps, words)
                                }
                            }
                        },
                    ),
            ) { (bands, frames, lines, cells), _ ->
                val rows = cells.chunked(count)
                val least = List(count) { at -> rows.maxOf { it[at].minIntrinsicWidth(Constraints.Infinity) } }
                val widths = equalWidths(least, room)
                val lefts = widths.runningFold(0, Int::plus)
                val width = lefts.last()
                val heights = rows.map { row -> row.withIndex().maxOf { (at, cell) -> cell.minIntrinsicHeight(widths[at]) } }
                val placed =
                    rows.mapIndexed {
                        index,
                        row,
                        ->
                        row.mapIndexed { at, cell -> cell.measure(Constraints.fixed(widths[at], heights[index])) }
                    }
                val rules = lines.map { it.measure(Constraints.fixedWidth(width)) }
                val height = heights.sum() + rules.sumOf { it.height }
                val band = bands.first().measure(Constraints.fixed(width, heights.first()))
                val columns = frames.mapIndexed { at, frame -> frame.measure(Constraints.fixed(widths[at], height)) }
                isWider = width > room
                askedEnd = asked?.let { lefts[it + 1] } ?: 0

                layout(width, height) {
                    band.placeRelative(0, 0)
                    columns.forEachIndexed { at, frame -> frame.placeRelative(lefts[at], 0) }
                    var y = 0
                    placed.forEachIndexed { index, row ->
                        rules.getOrNull(index - 1)?.let { rule ->
                            rule.placeRelative(0, y)
                            y += rule.height
                        }
                        row.forEachIndexed { at, cell -> cell.placeRelative(lefts[at], y) }
                        y += heights[index]
                    }
                }
            }
        }
    }
}

/** An equal share of [room] each, except a column whose longest word needs more. */
private fun equalWidths(
    least: List<Int>,
    room: Int,
): List<Int> {
    var wide = emptySet<Int>()
    while (wide.size < least.size) {
        val share = (room - wide.sumOf { least[it] }) / (least.size - wide.size)
        val more = least.indices.filter { it !in wide && least[it] > share }
        if (more.isEmpty()) return least.mapIndexed { at, width -> if (at in wide) width else share }
        wide = wide + more
    }
    return least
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
        Modifier.alpha(column.state.alpha).padding(horizontal = CELL_EDGE, vertical = 10.dp),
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
    val isShown = !cell.text.isNullOrEmpty() || state == GuidePartState.NOW
    Box(
        Modifier
            .padding(CELL_GAP)
            .alpha(state.alpha)
            .litPart(state)
            .then(if (isShown) Modifier.partState(state) else Modifier)
            .guidePart(cell.id, taps, if (isShown) look else PartLook(), RoundedCornerShape(ZoonkRadius.md))
            .padding(horizontal = CELL_EDGE - CELL_GAP, vertical = 8.dp),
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
private val CELL_GAP = 4.dp
private val CELL_EDGE = 12.dp
