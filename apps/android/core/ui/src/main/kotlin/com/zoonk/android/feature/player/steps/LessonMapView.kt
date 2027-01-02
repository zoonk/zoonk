package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.layout
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CollectionInfo
import androidx.compose.ui.semantics.CollectionItemInfo
import androidx.compose.ui.semantics.collectionInfo
import androidx.compose.ui.semantics.collectionItemInfo
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.drawing.Drawing
import com.zoonk.android.feature.player.drawing.DrawingPart
import com.zoonk.android.feature.player.drawing.areLong
import com.zoonk.android.feature.player.drawing.sizedTo
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.richtext.isolateRightToLeft
import com.zoonk.android.ui.richtext.keepWordsWhole
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LessonMap
import com.zoonk.api.models.LessonMapIdeasInner
import com.zoonk.api.models.LessonMapIdeasInnerCasesInner

/**
 * The lesson's ideas as a mind map around its title (concept 3's end screen), always all in view,
 * with nothing to tap: the end screen, the ⋮ sheet and the end of a spread draw it alike. A nested
 * map adds that each level sits inside the next.
 */
@Composable
fun LessonMapView(
    content: StepContent.Map,
    modifier: Modifier = Modifier,
) {
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        MindMap(content.title, content.map.what, content.map.ideas, content.drawing)
        if (content.map.shape == LessonMap.Shape.NESTED) {
            Text(
                stringResource(R.string.player_lesson_map_nested),
                Modifier.fillMaxWidth(),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

/**
 * The lesson's title in the middle and its ideas in reading order, each joined to the
 * title by a branch, where two cards fit side by side at the text's size (main's 22rem); one column
 * under the title where they don't. TalkBack reads the title, then the ideas in order.
 */
@Composable
private fun MindMap(
    title: String,
    what: String?,
    ideas: List<LessonMapIdeasInner>,
    drawing: Drawing?,
) {
    val line = MaterialTheme.colorScheme.outline
    var branches by remember { mutableStateOf(emptyList<Pair<Offset, Offset>>()) }

    Layout(
        content = {
            MapCenter(title, what)
            ideas.forEachIndexed { index, idea ->
                MindMapIdea(
                    index + 1,
                    idea,
                    drawing,
                    Modifier.semantics {
                        collectionItemInfo = CollectionItemInfo(rowIndex = index, rowSpan = 1, columnIndex = 0, columnSpan = 1)
                    },
                )
            }
        },
        modifier =
            Modifier
                .fillMaxWidth()
                .semantics {
                    isTraversalGroup = true
                    collectionInfo = CollectionInfo(rowCount = ideas.size, columnCount = 1)
                }.drawBehind {
                    val stroke = 1.5.dp.toPx()
                    branches.forEach { (from, to) ->
                        val path =
                            Path().apply {
                                moveTo(from.x, from.y)
                                cubicTo(from.x, (from.y + to.y) / 2, to.x, (from.y + to.y) / 2, to.x, to.y)
                            }
                        drawPath(path, line, style = Stroke(stroke))
                    }
                },
    ) { measurables, constraints ->
        val width = constraints.maxWidth
        val casesAt = ideas.indexOfFirst { it.cases != null }
        val twoColumns = width >= ((if (casesAt < 0) TWO_COLUMNS else TWO_SHORT_COLUMNS) * fontScale).roundToPx()
        val gap = MIND_MAP_GAP.roundToPx()
        val cardWidth = if (twoColumns) (width - gap) / 2 else width
        val slots =
            when {
                !twoColumns -> List(ideas.size) { IdeaSlot(0, it + 1, isWide = true) }
                casesAt >= 0 -> slotsAroundCases(ideas.size, casesAt)
                else -> ideaSlots(ideas.size)
            }
        val rows = slotRows(slots)
        val center = measurables.first().measure(Constraints(maxWidth = width))
        val cardParts = measurables.drop(1)
        val widths = slots.map { if (it.isWide) width else cardWidth }
        val heights = cardParts.mapIndexed { index, item -> item.minIntrinsicHeight(widths[index]) }
        val cards =
            cardParts.mapIndexed { index, item ->
                val rowHeight = heights.filterIndexed { other, _ -> slots[other].row == slots[index].row }.max()
                item.measure(Constraints.fixed(widths[index], rowHeight))
            }
        val tops = mutableMapOf<Int, Int>()
        val height =
            rows.fold(0) { top, row ->
                val spacing = if (row == rows.first) 0 else (if (twoColumns) MIND_MAP_ROW_GAP else ONE_COLUMN_GAP).roundToPx()
                tops[row] = top + spacing
                top + spacing +
                    if (row == 0) center.height else cards.filterIndexed { index, _ -> slots[index].row == row }.maxOf { it.height }
            }
        val cardX = { slot: IdeaSlot -> if (slot.isWide) 0 else (width - cardWidth) / 2 * (slot.column + 1) }
        // From middle to middle: what's drawn over the branches hides the rest.
        val hub = Offset(width / 2f, tops.getValue(0) + center.height / 2f)
        val mirror = layoutDirection == LayoutDirection.Rtl

        branches =
            cards.mapIndexed { index, card ->
                val slot = slots[index]
                val middle = cardX(slot) + card.width / 2f
                hub to Offset(if (mirror) width - middle else middle, tops.getValue(slot.row) + card.height / 2f)
            }

        layout(width, height) {
            center.placeRelative((width - center.width) / 2, tops.getValue(0))
            cards.forEachIndexed { index, card -> card.placeRelative(cardX(slots[index]), tops.getValue(slots[index].row)) }
        }
    }
}

/** The lesson's title, and what its idea is: the map's center, part of the page so nobody takes it for a button. */
@Composable
private fun MapCenter(
    title: String,
    what: String?,
) {
    Column(
        Modifier
            .semantics(mergeDescendants = true) { traversalIndex = -1f }
            .widthIn(max = CENTER_WIDTH)
            .background(MaterialTheme.colorScheme.background)
            .padding(16.dp, 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        val balanced = LineBreak.Heading
        Text(
            title,
            style = MaterialTheme.typography.headlineMedium.copy(lineBreak = balanced),
            textAlign = TextAlign.Center,
        )
        what?.let {
            Text(
                it,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium.copy(lineBreak = balanced),
                textAlign = TextAlign.Center,
            )
        }
    }
}

@Composable
private fun MindMapIdea(
    number: Int,
    idea: LessonMapIdeasInner,
    drawing: Drawing?,
    modifier: Modifier,
) {
    Column(
        modifier
            .semantics(mergeDescendants = true) {}
            .background(MaterialTheme.colorScheme.surfaceContainerLow, MaterialTheme.shapes.large)
            .border(HAIRLINE, MaterialTheme.colorScheme.outlineVariant, MaterialTheme.shapes.large)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            idea.icon?.let {
                LessonIconImage(
                    it,
                    CARD_ICON,
                    Modifier.layout { measurable, constraints ->
                        val icon = measurable.measure(constraints)
                        val out = ICON_OUT.roundToPx()
                        layout(icon.width - out, icon.height) { icon.placeRelative(-out, 0) }
                    },
                )
            }
            Column {
                Text(count(number), color = MaterialTheme.zoonk.faint, style = MaterialTheme.zoonkType.data)
                idea.label?.let {
                    Text(
                        isolateRightToLeft(keepWordsWhole(it)),
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                    )
                }
            }
        }
        RichInlineText(
            idea.text,
            // Main's idea text is quiet under its name and ink when it stands alone.
            style =
                MaterialTheme.typography.bodyMedium.copy(
                    color = if (idea.label == null) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                ),
        )
        val cases = idea.cases
        if (cases != null && drawing != null) MapCases(cases, drawing)
    }
}

/** The lesson's cases: what each looks like, the word they know, then its name. */
@Composable
private fun MapCases(
    cases: List<LessonMapIdeasInnerCasesInner>,
    drawing: Drawing,
) {
    val isLong = cases.map { it.part }.areLong()

    Column {
        cases.forEachIndexed { index, case ->
            if (index > 0) HorizontalDivider()
            if (isLong) {
                Column(Modifier.fillMaxWidth().padding(vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    DrawingPart(drawing, case.place.toInt(), case.part, LONG_CASE_BOX, Modifier.sizedTo(case.part, LONG_CASE_BOX))
                    CaseWords(case)
                }
            } else {
                Row(
                    Modifier.fillMaxWidth().heightIn(min = CASE_HEIGHT).padding(vertical = 6.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(Modifier.width(CASE_BOX.width), contentAlignment = Alignment.Center) {
                        DrawingPart(drawing, case.place.toInt(), case.part, CASE_BOX, Modifier.sizedTo(case.part, CASE_BOX))
                    }
                    CaseWords(case, Modifier.weight(1f))
                }
            }
        }
    }
}

@Composable
private fun CaseWords(
    case: LessonMapIdeasInnerCasesInner,
    modifier: Modifier = Modifier,
) {
    Column(modifier) {
        Text(case.word, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold))
        case.realName?.let { Text(it, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium)) }
        case.line?.let {
            RichInlineText(it, style = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant))
        }
    }
}

private val CENTER_WIDTH = 288.dp

private val CASE_BOX = DpSize(148.dp, 84.dp)

private val LONG_CASE_BOX = DpSize(288.dp, 84.dp)

private val CASE_HEIGHT = 56.dp

private val HAIRLINE = 1.dp

private val TWO_COLUMNS = 352.dp

/** With the cases on a line of their own, only short ideas share one. */
private val TWO_SHORT_COLUMNS = 312.dp

private val MIND_MAP_GAP = 12.dp

private val MIND_MAP_ROW_GAP = 28.dp

private val ONE_COLUMN_GAP = 20.dp

private val CARD_ICON = 36.dp

private val ICON_OUT = 4.dp
