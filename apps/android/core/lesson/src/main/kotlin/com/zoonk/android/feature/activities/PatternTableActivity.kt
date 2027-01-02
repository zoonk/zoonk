package com.zoonk.android.feature.activities

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.IntrinsicMeasurable
import androidx.compose.ui.layout.IntrinsicMeasureScope
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.MeasurePolicy
import androidx.compose.ui.layout.MeasureResult
import androidx.compose.ui.layout.MeasureScope
import androidx.compose.ui.layout.MultiContentMeasurePolicy
import androidx.compose.ui.layout.Placeable
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CollectionInfo
import androidx.compose.ui.semantics.CollectionItemInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.collectionInfo
import androidx.compose.ui.semantics.collectionItemInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.richtext.isRightToLeftText
import com.zoonk.android.ui.theme.ProvideLayoutDirection
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTableFieldsRowsInner
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentPatternTableValue as PatternTableContent

private typealias PatternRow = PlayableLibraryStepActivityContentPatternTableFieldsRowsInner

val patternTableRenderer =
    ActivityRenderer(
        canvas = { PatternTableActivity(it) },
    )

@Composable
private fun PatternTableActivity(props: ActivityProps) {
    val fields = (props.content as PatternTableContent).value.fields
    val blanks = fields.rows.indices.filter { fields.rows[it].blank }
    var filled by rememberWork("filled") { mutableStateOf(props.answer.assignmentPairs.orEmpty()) }
    var active by rememberWork("active") { mutableStateOf(nextOpenBlank(blanks, null, filled)) }
    val activeRow = active?.let(fields.rows::getOrNull)
    val modelStem = commonStem(fields.rows.map { it.model })
    val newStem = commonStem(fields.rows.map { it.answer })
    val expected = props.expected.assignmentPairs.orEmpty()
    val choose = choose@{ ending: String ->
        val row = active ?: return@choose
        val next = filled + ("$row" to ending)
        filled = next
        active = nextOpenBlank(blanks, row, next) ?: row
        props.onAnswerChange(if (blanks.all { "$it" in next }) assignmentAnswer(next) else null)
    }

    ActivityCanvas(gap = 16.dp) {
        PatternGrid(
            listOf(
                listOf<@Composable () -> Unit>(
                    {},
                    { WordHeader(fields.modelWord, fields.modelMeaning) },
                    { WordHeader(fields.newWord, fields.newMeaning) },
                ),
            ) +
                fields.rows.mapIndexed { index, row ->
                    listOf(
                        {
                            Text(row.label, style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium))
                            row.labelMeaning?.let {
                                Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                            }
                        },
                        { Form(row.model, modelStem) },
                        {
                            when {
                                !row.blank -> {
                                    Form(row.answer, newStem)
                                }

                                else -> {
                                    val stem = blankStem(fields.choices, row.answer)
                                    Box(contentAlignment = Alignment.CenterStart) {
                                        BlankRoom(stem, fields.choices, row.answer.removePrefix(stem))
                                        if (props.isChecked) {
                                            InColumnWidth { CheckedBlank(stem, filled["$index"], expected["$index"]) }
                                        } else {
                                            OpenBlank(row, stem, filled["$index"], active == index, !props.isLocked) {
                                                active = index
                                            }
                                        }
                                    }
                                }
                            }
                        },
                    )
                },
        )
        // Checked, the endings stay where they were with nothing to press, so the page holds still.
        if (activeRow != null) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    stringResource(R.string.activities_pattern_which_ending, activeRow.label),
                    if (props.isChecked) Modifier.reservesRoom() else Modifier,
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                )
                ActivitySelectGrid(
                    fields.choices,
                    label = stringResource(R.string.activities_pattern_endings, activeRow.label),
                    columns = if (fields.choices.size > SHORT_CHOICES) 4 else 3,
                    modifier = if (props.isChecked) Modifier.alpha(CHECKED_ALPHA).clearAndSetSemantics {} else Modifier,
                ) { choice ->
                    ActivityTile(
                        picked = !props.isChecked && filled["$active"] == choice,
                        result = null,
                        onClick = { choose(choice) },
                        enabled = !props.isLocked && !props.isChecked,
                        role = Role.RadioButton,
                    ) {
                        Text("-$choice", style = MaterialTheme.typography.bodyLarge)
                    }
                }
            }
        }
    }
}

/**
 * Main's pattern table, laid out as a browser lays out a table: columns wrap between words to fit
 * the width. When even the longest words don't fit (a large font on a phone), each row stacks its
 * label over its two forms instead, so the form the learner completes stays in view.
 */
@Composable
private fun PatternGrid(rows: List<List<@Composable () -> Unit>>) {
    val line = MaterialTheme.colorScheme.outlineVariant

    BoxWithConstraints(Modifier.fillMaxWidth().clip(RoundedCornerShape(ZoonkRadius.xl)).background(MaterialTheme.colorScheme.surface)) {
        val available = constraints.maxWidth
        Layout(
            content = {
                rows.forEachIndexed { rowIndex, row ->
                    if (rowIndex > 0) Box(Modifier.background(line))
                    row.forEachIndexed { columnIndex, cell ->
                        Column(
                            Modifier
                                .semantics(mergeDescendants = true) {
                                    collectionItemInfo = CollectionItemInfo(rowIndex, 1, columnIndex, 1)
                                    if (rowIndex == 0 || columnIndex == 0) heading()
                                }.padding(8.dp),
                            verticalArrangement = Arrangement.Center,
                        ) { cell() }
                    }
                }
            },
            modifier =
                Modifier
                    .semantics { collectionInfo = CollectionInfo(rows.size, rows.first().size) }
                    .padding(horizontal = 8.dp, vertical = 4.dp),
        ) { measurables, _ ->
            val columns = rows.first().size
            val room = available - 16.dp.roundToPx()
            val divider = 1.dp.roundToPx()
            val header = measurables.take(columns)
            val body = measurables.drop(columns).chunked(columns + 1).map { it.first() to it.drop(1) }
            val cells = listOf(header) + body.map { it.second }
            val narrowest = (0 until columns).map { column -> cells.maxOf { it[column].minIntrinsicWidth(Int.MAX_VALUE) } }
            val stacked = narrowest.sum() > room
            val widths =
                if (stacked) {
                    List(columns) { room / (columns - 1) }
                } else {
                    tableWidths(
                        narrowest,
                        (0 until columns).map { column ->
                            cells.maxOf { it[column].maxIntrinsicWidth(Int.MAX_VALUE) }
                        },
                        room,
                    )
                }
            val width = if (stacked) room else widths.sum()

            fun sideBySide(
                row: List<Measurable>,
                cellWidths: List<Int>,
            ): List<Pair<Placeable, Int>> {
                val height = row.indices.maxOf { row[it].minIntrinsicHeight(cellWidths[it]) }
                var x = 0
                return row.mapIndexed { index, cell ->
                    (cell.measure(Constraints.fixed(cellWidths[index], height)) to x).also {
                        x +=
                            cellWidths[index]
                    }
                }
            }

            val lines =
                cells
                    .mapIndexed { rowIndex, row ->
                        val rule =
                            if (rowIndex >
                                0
                            ) {
                                listOf(listOf(body[rowIndex - 1].first.measure(Constraints.fixed(width, divider)) to 0))
                            } else {
                                emptyList()
                            }
                        if (!stacked) {
                            rule + listOf(sideBySide(row, widths))
                        } else {
                            val label = row.first()
                            val labelHeight = if (rowIndex == 0) 0 else label.minIntrinsicHeight(room)
                            rule +
                                listOf(
                                    listOf(label.measure(Constraints.fixed(room, labelHeight)) to 0),
                                    sideBySide(row.drop(1), widths.drop(1)),
                                )
                        }
                    }.flatten()
            layout(width, lines.sumOf { line -> line.maxOf { it.first.height } }) {
                var y = 0
                lines.forEach { line ->
                    line.forEach { (cell, x) -> cell.placeRelative(x, y) }
                    y += line.maxOf { it.first.height }
                }
            }
        }
    }
}

@Composable
private fun WordHeader(
    word: String,
    meaning: String?,
) {
    Text(word, style = MaterialTheme.typography.titleMedium)
    meaning?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall) }
}

@Composable
private fun Form(
    form: String,
    stem: String,
) {
    val parts = splitForm(form, stem)
    val accent = MaterialTheme.zoonk.vizAccent
    Text(
        buildAnnotatedString {
            append(parts.stem)
            withStyle(SpanStyle(color = accent, fontWeight = FontWeight.SemiBold)) { append(parts.ending) }
        },
        style = MaterialTheme.typography.bodyLarge,
    )
}

@Composable
private fun OpenBlank(
    row: PatternRow,
    stem: String,
    chosen: String?,
    isActive: Boolean,
    enabled: Boolean,
    onSelect: () -> Unit,
) {
    val accent = MaterialTheme.zoonk.vizAccent
    val label = stringResource(R.string.activities_pattern_blank, row.label, stem + (chosen ?: "…"))
    val shape = RoundedCornerShape(ZoonkRadius.xl)

    BlankFace(
        stem,
        chosen,
        isActive,
        Modifier
            .offset(x = (-8).dp)
            .blankSize()
            .clip(shape)
            .border(2.dp, if (isActive) accent else Color.Transparent, shape)
            .selectable(selected = isActive, enabled = enabled, role = Role.Button, onClick = onSelect)
            .clearAndSetSemantics { contentDescription = label },
    )
}

private fun Modifier.blankSize(): Modifier = heightIn(min = 48.dp).widthIn(min = 96.dp)

@Composable
private fun BlankFace(
    stem: String,
    chosen: String?,
    isActive: Boolean,
    modifier: Modifier,
) {
    val accent = MaterialTheme.zoonk.vizAccent
    val direction = if (isRightToLeftText(stem)) LayoutDirection.Rtl else LocalLayoutDirection.current
    Box(modifier.padding(horizontal = 8.dp), contentAlignment = Alignment.CenterStart) {
        ProvideLayoutDirection(direction) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    buildAnnotatedString {
                        append(stem)
                        if (chosen != null) withStyle(SpanStyle(color = accent, fontWeight = FontWeight.SemiBold)) { append(chosen) }
                    },
                    style = MaterialTheme.typography.bodyLarge,
                )
                if (chosen == null) {
                    val line = if (isActive) accent else MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = HALF)
                    Box(
                        Modifier
                            .padding(start = 2.dp)
                            .size(width = 36.dp, height = 20.dp)
                            .background(if (isActive) MaterialTheme.zoonk.vizAccentSoft else Color.Transparent)
                            .drawBehind {
                                drawLine(line, Offset(0f, size.height), Offset(size.width, size.height), strokeWidth = 2.dp.toPx())
                            },
                    )
                }
            }
        }
    }
}

/**
 * Size the cell for every ending, and for every ending checked against [right], so picking one or checking it moves no
 * column or row. The checked pair wraps in the width the column already has, so its room is height only.
 */
@Composable
private fun BlankRoom(
    stem: String,
    choices: List<String>,
    right: String,
) {
    Layout(
        contents =
            listOf(
                { (listOf(null) + choices).forEach { BlankFace(stem, it, isActive = false, modifier = Modifier.blankSize()) } },
                { choices.forEach { CheckedBlank(stem, it, right) } },
            ),
        modifier = Modifier.reservesRoom(),
        measurePolicy = BlankRoomPolicy,
    )
}

private object BlankRoomPolicy : MultiContentMeasurePolicy {
    override fun MeasureScope.measure(
        measurables: List<List<Measurable>>,
        constraints: Constraints,
    ): MeasureResult {
        val (faces, checked) = measurables
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val sized = faces.map { it.measure(loose) }
        val width = sized.maxOf { it.width }
        val pairs = checked.map { it.measure(loose.copy(maxWidth = if (loose.hasBoundedWidth) loose.maxWidth else width)) }
        val height = (sized + pairs).maxOf { it.height }
        return layout(width, height) {}
    }

    override fun IntrinsicMeasureScope.minIntrinsicWidth(
        measurables: List<List<IntrinsicMeasurable>>,
        height: Int,
    ) = measurables.first().maxOf { it.minIntrinsicWidth(height) }

    override fun IntrinsicMeasureScope.maxIntrinsicWidth(
        measurables: List<List<IntrinsicMeasurable>>,
        height: Int,
    ) = measurables.first().maxOf { it.maxIntrinsicWidth(height) }

    override fun IntrinsicMeasureScope.minIntrinsicHeight(
        measurables: List<List<IntrinsicMeasurable>>,
        width: Int,
    ) = measurables.flatten().maxOf { it.minIntrinsicHeight(width) }

    override fun IntrinsicMeasureScope.maxIntrinsicHeight(
        measurables: List<List<IntrinsicMeasurable>>,
        width: Int,
    ) = measurables.flatten().maxOf { it.maxIntrinsicHeight(width) }
}

/**
 * Main's checked pair (`w-0 min-w-full`): it takes the width its column already has and wraps in it, so
 * Check never widens the column at the labels' expense.
 */
@Composable
private fun InColumnWidth(content: @Composable () -> Unit) {
    Layout(
        content = content,
        measurePolicy =
            object : MeasurePolicy {
                override fun MeasureScope.measure(
                    measurables: List<Measurable>,
                    constraints: Constraints,
                ): MeasureResult {
                    val placeable = measurables.single().measure(constraints.copy(minWidth = 0))
                    return layout(placeable.width, placeable.height) { placeable.place(0, 0) }
                }

                override fun IntrinsicMeasureScope.minIntrinsicWidth(
                    measurables: List<IntrinsicMeasurable>,
                    height: Int,
                ) = 0

                override fun IntrinsicMeasureScope.maxIntrinsicWidth(
                    measurables: List<IntrinsicMeasurable>,
                    height: Int,
                ) = 0
            },
    )
}

@Composable
private fun CheckedBlank(
    stem: String,
    chosen: String?,
    expected: String?,
) {
    val right = chosen != null && chosen == expected
    val colors = MaterialTheme.colorScheme
    val correction = stringResource(R.string.activities_correct_answer, stem + expected.orEmpty())
    Text(
        buildAnnotatedString {
            withStyle(
                SpanStyle(
                    color = if (right) colors.onTertiaryContainer else colors.error,
                    textDecoration = if (right) null else TextDecoration.LineThrough,
                ),
            ) {
                append(stem)
                withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(chosen.orEmpty()) }
            }
            if (!right && expected != null) {
                append("  ")
                withStyle(SpanStyle(color = colors.onTertiaryContainer)) {
                    append(stem)
                    withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(expected) }
                }
            }
        },
        modifier =
            if (right ||
                expected == null
            ) {
                Modifier
            } else {
                Modifier.semantics { contentDescription = "${stem}${chosen.orEmpty()}, $correction" }
            },
        style = MaterialTheme.typography.bodyLarge,
    )
}

private const val SHORT_CHOICES = 3
private const val HALF = 0.5f

/**
 * A browser's automatic table widths: every column at its widest when that fits, sharing the rest;
 * otherwise each between its narrowest and widest in proportion; at its narrowest when even that doesn't fit.
 */
internal fun tableWidths(
    narrowest: List<Int>,
    widest: List<Int>,
    room: Int,
): List<Int> {
    val most = widest.sum()
    val least = narrowest.sum()
    return when {
        most <= room -> widest.map { it + (room - most) / widest.size }
        least >= room -> narrowest
        else -> narrowest.zip(widest) { low, high -> low + ((high - low).toLong() * (room - least) / (most - least)).toInt() }
    }
}

private const val CHECKED_ALPHA = 0.6f
