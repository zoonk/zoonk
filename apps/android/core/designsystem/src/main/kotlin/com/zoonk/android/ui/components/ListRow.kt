package com.zoonk.android.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.indication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.addOutline
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.collapse
import androidx.compose.ui.semantics.expand
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import kotlin.math.ceil
import kotlin.math.roundToInt

/**
 * Main's `ListRow`, as every list draws its rows: a mark, the title (`ListRowTitle`) over its
 * description, and mono data at its end (`ListRowTrailing`), 11dp above and below the words and at
 * least 48dp tall. [highlighted] is the learner's place, on `muted` with `lg` corners reaching 10dp
 * past the words, as main's, or on [highlightColor] where the list's own surface is already `muted` (search's results), in
 * [highlightShape] where a list rounds its rows more; a row with [expanded] opens what's under it, TalkBack hearing whether
 * it's open after [stateDescription]. [meta] (numbers, a date, the Plus mark) ends the headline and
 * moves under it when the words would get too little room. [trailing] is a control at the row's end,
 * such as a switch or a button (main's `SettingRow`). [leading] is a mark at least a line tall, or a
 * larger picture (an avatar). A [busy] row's end (its chevron, or its [meta] without one) turns
 * into a spinner while it works ([BusyContent]); a row that isn't [enabled] dims, and with
 * [focusableWhenDisabled], as one waiting on another control's request, keeps its focus. Rows reach the list's edges and inset
 * their own content by [LIST_ITEM_INSET]; a nested row moves its mark and words in by [indent], so its highlight still
 * spans the list. [lead] puts a number or date on the first line; the value
 * and end stay centered on the row. A row that opens a page ends with main's chevron; one
 * that acts in place (a "Show more", logging out) passes [chevron] `false`, and one whose [trailing]
 * is a value rather than a control passes `true`; a row that can't open in a list whose other rows end with
 * a glyph passes [chevronSpace], so its value ends where theirs do (main's `ListRowChevronSpace`). [onLongClick] opens what else a tappable row offers,
 * such as a menu, which TalkBack names with [onLongClickLabel]. The mark is centered on the words beside one
 * or two lines (the title however it wraps, a value moved under it, each description) and on the first line
 * beside three or more (E5); a text lead is always on the first. A [footer] runs under the row's first line, from where
 * its words start to its end, past its value and its end control, which stay on that line: Today's next block holds
 * what it settles in the learner's question, its subject and its test there, as main's next row does. Each of the
 * footer's children is a line of its own, [FOOTER_GAP] apart, and counts toward E5's lines. A headline set larger than
 * `titleSmall` passes its style as [headlineStyle], so a mark on the first line sits on a line of its size.
 */
@Composable
fun ListRow(
    headline: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    onLongClickLabel: String? = null,
    onLongClick: (() -> Unit)? = null,
    enabled: Boolean = true,
    focusableWhenDisabled: Boolean = false,
    busy: Boolean = false,
    highlighted: Boolean = false,
    highlightColor: Color = MaterialTheme.colorScheme.surfaceContainerHigh,
    highlightShape: Shape = RoundedCornerShape(ZoonkRadius.lg),
    interactionSource: MutableInteractionSource? = null,
    indent: Dp = 0.dp,
    expanded: Boolean? = null,
    stateDescription: String? = null,
    leading: (@Composable () -> Unit)? = null,
    lead: (@Composable () -> Unit)? = null,
    supporting: (@Composable () -> Unit)? = null,
    footer: (@Composable () -> Unit)? = null,
    headlineStyle: TextStyle = MaterialTheme.typography.titleSmall,
    meta: (@Composable () -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
    chevron: Boolean = onClick != null && expanded == null && trailing == null,
    chevronSpace: Boolean = false,
    headlineBasis: Dp? = null,
) {
    require(leading == null || lead == null)
    val openWords = expanded?.let { stringResource(if (it) R.string.disclosure_expanded else R.string.disclosure_collapsed) }
    val state =
        when {
            stateDescription != null && openWords != null -> stringResource(R.string.list_row_states, stateDescription, openWords)
            else -> stateDescription ?: openWords
        }
    val keepsSlot = chevronSpace && !chevron && expanded == null && trailing == null
    val endSlot = END_SLOT * glyphScale()
    val ink = MaterialTheme.colorScheme.onSurface
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    val interaction = interactionSource ?: remember { MutableInteractionSource() }
    val row =
        modifier
            .layoutPart(
                LayoutPart.LIST,
                LayoutPart.Part.Row,
                // A row keeping an empty end slot ends its value where the slot starts.
                endInset = if (keepsSlot) LIST_ITEM_INSET + endSlot + LEADING_GAP else LIST_ITEM_INSET,
            ).fillMaxWidth()
            .heightIn(min = MIN_HEIGHT)
            // The whole row takes the tap; its ripple stays inside the highlight's rounded shape.
            .then(
                if (onClick != null) {
                    Modifier.busyClickable(
                        busy,
                        interaction,
                        indication = null,
                        enabled,
                        focusableWhenDisabled,
                        onLongClickLabel,
                        onLongClick,
                        onClick,
                    )
                } else {
                    Modifier.semantics(mergeDescendants = true) {}
                },
            ).semantics {
                if (state != null) this.stateDescription = state
                if (expanded != null && onClick != null) {
                    val toggle = {
                        onClick()
                        true
                    }
                    if (expanded) collapse(action = toggle) else expand(action = toggle)
                }
            }.padding(horizontal = LIST_ITEM_INSET - HIGHLIGHT_OUTSET, vertical = HIGHLIGHT_INSET)
            .clipDrawing(highlightShape)
            .background(if (highlighted) highlightColor else Color.Transparent)
            .indication(interaction, ripple())
            .alpha(if (onClick != null && !enabled && !busy) DISABLED_ALPHA else 1f)
            .padding(start = HIGHLIGHT_OUTSET + indent, end = HIGHLIGHT_OUTSET, top = WORDS_PADDING, bottom = WORDS_PADDING)
    val parts = remember { RowParts() }
    val markSlot = markSize()
    val nudge = MARK_NUDGE * glyphScale()
    val line: @Composable RowScope.() -> Unit = {
        RowContent(
            parts = parts,
            firstLine = headlineStyle,
            headlineBasis = headlineBasis,
            leadingOnFirstLine = lead != null,
            modifier = Modifier.weight(1f),
            mark =
                (leading ?: lead)?.let { content ->
                    {
                        CompositionLocalProvider(LocalContentColor provides quiet, LocalMarkEdge provides ButtonEdge.Start) {
                            Box(
                                Modifier
                                    .sizeIn(
                                        minWidth = markSlot,
                                        minHeight = markSlot,
                                    ).glyphNudge(markSlot, nudge)
                                    .layoutPart(LayoutPart.LIST, if (lead != null) LayoutPart.Part.Lead else LayoutPart.Part.Mark),
                                contentAlignment = Alignment.Center,
                            ) { content() }
                        }
                    }
                },
            title = {
                CompositionLocalProvider(LocalContentColor provides ink) {
                    ProvideTextStyle(MaterialTheme.typography.titleSmall) {
                        Column(
                            Modifier.layoutPart(LayoutPart.LIST, LayoutPart.Part.Label),
                            verticalArrangement = Arrangement.spacedBy(1.dp),
                        ) { headline() }
                    }
                }
            },
            value =
                meta?.let { value ->
                    {
                        BusyContent(busy && !chevron) {
                            CompositionLocalProvider(LocalContentColor provides quiet) {
                                ProvideTextStyle(MaterialTheme.zoonkType.data) {
                                    Row(
                                        Modifier.layoutPart(LayoutPart.LIST, LayoutPart.Part.Value),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) { value() }
                                }
                            }
                        }
                    }
                },
            descriptions =
                supporting?.let { lines ->
                    {
                        CompositionLocalProvider(LocalContentColor provides quiet) {
                            ProvideTextStyle(MaterialTheme.typography.bodySmall) {
                                Descriptions(
                                    parts,
                                    Modifier.layoutPart(LayoutPart.LIST, LayoutPart.Part.Note).drawnDescriptions { parts.descriptions },
                                    lines,
                                )
                            }
                        }
                    }
                },
        )

        expanded?.let { open ->
            EndGlyph(if (open) R.drawable.ic_row_fold_open else R.drawable.ic_row_fold, quiet)
        }

        trailing?.let { end -> Box(Modifier.layoutPart(LayoutPart.LIST, LayoutPart.Part.End).reachIntoRowPadding()) { end() } }

        when {
            chevron -> BusyContent(busy) { ListRowChevron() }
            keepsSlot -> Spacer(Modifier.width(endSlot))
        }
    }

    if (footer == null) {
        parts.footerLines = 0
        Row(row, horizontalArrangement = Arrangement.spacedBy(LEADING_GAP), verticalAlignment = Alignment.CenterVertically, content = line)
    } else {
        val footerStart = if (leading != null || lead != null) markSize() + LEADING_GAP else 0.dp
        Layout(
            contents =
                listOf(
                    {
                        Row(
                            Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(LEADING_GAP),
                            verticalAlignment = Alignment.CenterVertically,
                            content = line,
                        )
                    },
                    {
                        CompositionLocalProvider(LocalContentColor provides quiet) {
                            ProvideTextStyle(MaterialTheme.typography.bodySmall) { footer() }
                        }
                    },
                ),
            modifier = row,
        ) { (lines, footers), constraints ->
            val gap = FOOTER_GAP.roundToPx()
            val start = footerStart.roundToPx()
            val loose = constraints.copy(minWidth = 0, minHeight = 0)
            // The footer first: the row's first line places its mark by how many lines the footer adds.
            val footerPlaceables =
                footers
                    .map { it.measure(loose.copy(maxWidth = (constraints.maxWidth - start).coerceAtLeast(0))) }
                    .filter { it.width > 0 && it.height > 0 }
            parts.footerLines = footerPlaceables.size
            val linePlaceable = lines.first().measure(loose)
            val height = linePlaceable.height + footerPlaceables.sumOf { it.height + gap }
            layout(constraints.maxWidth, maxOf(height, constraints.minHeight)) {
                linePlaceable.placeRelative(0, 0)
                var y = linePlaceable.height + gap
                footerPlaceables.forEach {
                    it.placeRelative(start, y)
                    y += it.height + gap
                }
            }
        }
    }
}

@Composable
internal fun OnFirstLine(
    box: Dp,
    content: @Composable () -> Unit,
) {
    Layout(content) { measurables, constraints ->
        val parts = measurables.map { it.measure(constraints.copy(minHeight = 0)) }
        val height = box.roundToPx()
        layout(parts.maxOfOrNull { it.width } ?: 0, height) {
            parts.forEach { it.placeRelative(0, (height - it.height) / 2) }
        }
    }
}

@Composable
fun OnFirstLine(
    style: TextStyle,
    content: @Composable () -> Unit,
) = OnFirstLine(lineHeight(style), content)

/** A line of [style] as the text lays it out at this text size, nonlinear scaling included. */
@Composable
internal fun lineHeight(style: TextStyle): Dp {
    val measurer = rememberTextMeasurer()
    val height = remember(style, measurer) { measurer.measure("A", style, maxLines = 1).size.height }
    return with(LocalDensity.current) { height.toDp() }
}

/** Main's `RowChevron`: what a row that opens a page ends with, quieter than its words, its ink on the end edge. */
@Composable
fun ListRowChevron() {
    EndGlyph(R.drawable.ic_row_chevron, MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f))
}

/** Main's plus at a row's end: the row starts something new where its neighbors open a page, in the chevron's slot and ink. */
@Composable
fun ListRowPlus() {
    EndGlyph(R.drawable.ic_row_plus, MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f))
}

/** Main's `ListRowChevronSpace`: the chevron's empty slot, so a header's words end where the rows' values do. */
@Composable
fun ListRowChevronSpace() {
    Spacer(Modifier.width(END_SLOT * glyphScale()))
}

/**
 * A row's end glyph in main's 16dp slot, its ink on the slot's end: the drawables are cut to their ink, so
 * the value before a chevron ends where the value before a fold arrow, or before an empty slot, does. Slot and
 * glyph grow with the text as the row's mark does ([glyphScale]).
 */
@Composable
private fun EndGlyph(
    @DrawableRes glyph: Int,
    tint: Color,
) {
    val painter = painterResource(glyph)
    val scale = glyphScale()
    val size = with(LocalDensity.current) { painter.intrinsicSize.toDpSize() } * scale
    Box(Modifier.width(END_SLOT * scale), contentAlignment = Alignment.CenterEnd) {
        Icon(
            painter,
            contentDescription = null,
            modifier = Modifier.layoutPart(LayoutPart.LIST, LayoutPart.Part.End).size(size),
            tint = tint,
        )
    }
}

/** A [ListRow] `headlineBasis` that keeps the title whole on its line, moving the value under it when both don't fit. */
val WHOLE_HEADLINE = Dp.Infinity

/** Where a row's words start, past its mark, for what opens under a row to line up with them. */
@Composable
fun listRowWordsStart(): Dp = LIST_ITEM_INSET + markSize() + LEADING_GAP

/** The center line of a row's mark, from the row's start, for what's drawn through a list's marks (the Plan's path). */
@Composable
fun listRowMarkCenter(): Dp = LIST_ITEM_INSET + markSize() / 2 - MARK_NUDGE * glyphScale()

/**
 * A mark and words that aren't a list row, in a row's leading slot and gap so their words start where
 * rows' do. The mark centers on the first line of [firstLine].
 */
@Composable
fun MarkedLine(
    firstLine: TextStyle,
    mark: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    val slot = markSize()
    val nudge = MARK_NUDGE * glyphScale()
    RowContent(
        parts = remember { RowParts() },
        firstLine = firstLine,
        leadingOnFirstLine = true,
        modifier = modifier,
        mark = {
            CompositionLocalProvider(LocalMarkEdge provides ButtonEdge.Start) {
                Box(
                    Modifier.widthIn(min = slot).glyphNudge(slot, nudge),
                    contentAlignment = Alignment.Center,
                ) { mark() }
            }
        },
        title = content,
    )
}

/**
 * A row's mark, title, value and descriptions, placed as E5 and E6 say. The value sits at the end, past
 * [VALUE_GAP], so a list's values keep one column however its titles wrap, and moves under the title only
 * when the title would get less than [headlineBasis] (or what it needs) or the words are narrower than
 * [STACKED_REMS], as main's title row wraps. Beside one or two lines (the title however it wraps, a value moved under it, each description)
 * the mark is centered on the words; beside three or more, or as a text lead ([leadingOnFirstLine]), it is
 * centered on the first line, a line as tall as [firstLine]'s at this text size. A value beside the words
 * sits on the row's center.
 */
@Composable
private fun RowContent(
    parts: RowParts,
    firstLine: TextStyle,
    leadingOnFirstLine: Boolean,
    modifier: Modifier,
    mark: (@Composable () -> Unit)?,
    title: @Composable () -> Unit,
    value: (@Composable () -> Unit)? = null,
    descriptions: (@Composable () -> Unit)? = null,
    headlineBasis: Dp? = null,
) {
    val measurer = rememberTextMeasurer()
    // As the words' own style lays a line out at this text size, nonlinear scaling included.
    val line = remember(firstLine, measurer) { measurer.measure("A", firstLine, maxLines = 1).size.height }
    Layout(
        contents = listOf(mark ?: {}, title, value ?: {}, descriptions ?: {}),
        modifier = modifier,
    ) { (marks, titles, values, notes), constraints ->
        val loose = Constraints(maxWidth = constraints.maxWidth)
        val markPlaceable = marks.firstOrNull()?.measure(loose)
        val wordsStart = markPlaceable?.let { it.width + LEADING_GAP.roundToPx() } ?: 0
        val width = (constraints.maxWidth - wordsStart).coerceAtLeast(0)
        val valuePlaceable = values.firstOrNull()?.measure(Constraints(maxWidth = width))?.takeIf { it.width > 0 }
        val titleMeasurable = titles.first()
        val room = width - (valuePlaceable?.let { it.width + VALUE_GAP.roundToPx() } ?: 0)
        val notesMeasurable = notes.firstOrNull()
        val rem = REM.toPx()
        val basis = headlineBasis?.roundToPx() ?: (TITLE_BASIS_REMS * rem).roundToInt()
        val beside =
            valuePlaceable == null ||
                (
                    width >= STACKED_REMS * rem &&
                        room >= titleMeasurable.minIntrinsicWidth(Constraints.Infinity) &&
                        room >= (notesMeasurable?.minIntrinsicWidth(Constraints.Infinity) ?: 0) &&
                        room >= minOf(titleMeasurable.maxIntrinsicWidth(Constraints.Infinity), basis)
                )
        val textWidth = if (beside) room.coerceAtLeast(0) else width
        val titlePlaceable = titleMeasurable.measure(Constraints(maxWidth = textWidth))
        val notesPlaceable = notesMeasurable?.measure(Constraints(maxWidth = textWidth))
        if (notesPlaceable == null) parts.descriptions = 0
        val under = if (beside) null else valuePlaceable
        parts.stacked = under != null
        val wordsHeight = titlePlaceable.height + (under?.height ?: 0) + (notesPlaceable?.height ?: 0)
        val markHeight = markPlaceable?.height ?: 0
        // The words' measuring has just counted their lines.
        val middle = if (markPlaceable != null && (leadingOnFirstLine || parts.lines >= THREE_LINES)) line else wordsHeight
        // Whichever reaches higher above the middle sets the top.
        val markTop = ((middle - markHeight) / 2f).coerceAtLeast(0f).roundToInt()
        val wordsTop = ((markHeight - middle) / 2f).coerceAtLeast(0f).roundToInt()
        val wordsAndMarkHeight = maxOf(markTop + markHeight, wordsTop + wordsHeight)
        val drawn = maxOf(wordsAndMarkHeight, if (beside) valuePlaceable?.height ?: 0 else 0)
        // Taller than what it draws (the row's touch height): the mark and words stay together in the middle.
        val height = maxOf(drawn, constraints.minHeight)
        val inset = (height - drawn) / 2
        layout(constraints.maxWidth, height) {
            val wordsInset = inset + (drawn - wordsAndMarkHeight) / 2
            markPlaceable?.placeRelative(0, wordsInset + markTop)
            var y = wordsInset + wordsTop
            titlePlaceable.placeRelative(wordsStart, y)
            y += titlePlaceable.height
            under?.let {
                it.placeRelative(wordsStart, y)
                y += it.height
            }
            notesPlaceable?.placeRelative(wordsStart, y)
            if (beside) valuePlaceable?.let { it.placeRelative(constraints.maxWidth - it.width, (height - it.height) / 2) }
        }
    }
}

/**
 * What a row's words hold, counted as E5 counts lines: the title (wrapped or not), a value moved under it,
 * each description and each line of its footer. Its layouts write it while they measure, before the mark is placed.
 */
private class RowParts {
    var stacked = false
    var descriptions = 0
    var footerLines = 0
    val lines get() = 1 + (if (stacked) 1 else 0) + descriptions + footerLines
}

/**
 * A row's descriptions, one under another and 1dp under the title, counted for [RowParts]; none take no room.
 * A child is drawn when it has a size, so a caller's sized content counts; a blank string never gets here
 * ([listRowDescription] omits it), and a zero-width one measures no width.
 */
@Composable
private fun Descriptions(
    parts: RowParts,
    modifier: Modifier,
    content: @Composable () -> Unit,
) {
    Layout(content, modifier) { measurables, constraints ->
        val gap = 1.dp.roundToPx()
        // A slot child that draws nothing (an empty text measures no width) is no description: not placed, not counted.
        val placeables =
            measurables.map { it.measure(constraints.copy(minWidth = 0, minHeight = 0)) }.filter {
                it.width > 0 &&
                    it.height > 0
            }
        parts.descriptions = placeables.size
        val height = placeables.sumOf { it.height + gap }
        layout(placeables.maxOfOrNull { it.width } ?: 0, height) {
            var y = gap
            placeables.forEach {
                it.placeRelative(0, y)
                y += it.height + gap
            }
        }
    }
}

/** A row's description from a string that may say nothing: none at all when it's null or blank, so the row stays one line. */
fun listRowDescription(
    text: String?,
    color: Color = Color.Unspecified,
): (@Composable () -> Unit)? = text?.takeUnless(::isBlankWords)?.let { { ListRowSentence(it, color = color) } }

/** Fill the row. When only the last word spills, let the word before it spill too, if they fit. */
@Composable
fun ListRowSentence(
    text: String,
    modifier: Modifier = Modifier,
    color: Color = Color.Unspecified,
) {
    val base = LocalTextStyle.current
    val style = base.copy(lineBreak = base.lineBreak.copy(strategy = LineBreak.Strategy.HighQuality))
    val measurer = rememberTextMeasurer(cacheSize = 2)
    Text(
        text,
        modifier.layout { measurable, constraints ->
            val limit =
                if (constraints.hasFixedWidth || measurable.maxIntrinsicWidth(Constraints.Infinity) <= constraints.maxWidth) {
                    constraints.maxWidth
                } else {
                    measurer.sentenceWidth(text, style, constraints)
                }
            val child = measurable.measure(constraints.copy(maxWidth = limit))
            layout(child.width, child.height) { child.placeRelative(0, 0) }
        },
        color = color,
        style = style,
    )
}

private fun TextMeasurer.sentenceWidth(
    text: String,
    style: TextStyle,
    constraints: Constraints,
): Int {
    val width = constraints.maxWidth
    val lines = measure(text, style, constraints = Constraints(maxWidth = width))
    val last = lines.lineCount - 1
    val gap = text.lastIndexOf(' ')
    if (last < 1 || gap < 1 || lines.getLineStart(last) != gap + 1) return width

    // Take one pixel off the previous line, only if that moves a whole word without adding a line.
    val previous = lines.getLineRight(last - 1) - lines.getLineLeft(last - 1)
    val narrower = ceil(previous).toInt() - 1
    if (narrower < maxOf(1, constraints.minWidth) || narrower >= width) return width
    val trial = measure(text, style, constraints = Constraints(maxWidth = narrower))
    if (trial.lineCount != lines.lineCount) return width
    val start = trial.getLineStart(last)
    return if (start in 1 until gap && text[start - 1] == ' ') narrower else width
}

/** Says nothing: empty, or only spaces and invisible characters (a zero-width space, a joiner). */
fun isBlankWords(text: String): Boolean =
    text.all {
        it.isWhitespace() || Character.isSpaceChar(it) ||
            Character.getType(it) == Character.FORMAT.toInt()
    }

/** Rows reach past their column's margin by [amount] on each side, so their words line up with the headings above them. */
fun Modifier.bleed(amount: Dp): Modifier =
    layout { measurable, constraints ->
        val extra = (amount * 2).roundToPx()
        val wide =
            if (constraints.hasBoundedWidth) {
                constraints.copy(minWidth = constraints.minWidth + extra, maxWidth = constraints.maxWidth + extra)
            } else {
                constraints
            }
        val placeable = measurable.measure(wide)
        layout(placeable.width - extra, placeable.height) { placeable.placeRelative(-amount.roundToPx(), 0) }
    }

/**
 * Main's `-my-2.75` on a row's end control: its touch target reaches into the room above and below the
 * words instead of setting the row's height, so a row with a menu is as tall as one without.
 */
private fun Modifier.reachIntoRowPadding(): Modifier =
    layout { measurable, constraints ->
        val placeable = measurable.measure(constraints.copy(minHeight = 0))
        val height = (placeable.height - 2 * ROW_PADDING.roundToPx()).coerceAtLeast(0)
        layout(placeable.width, height) { placeable.placeRelative(0, (height - placeable.height) / 2) }
    }

/**
 * Clips what the row draws (its highlight, its ripple) to [shape], but not where it takes a touch:
 * an end control's target reaches past the words' box ([reachIntoRowPadding]).
 */
private fun Modifier.clipDrawing(shape: Shape): Modifier =
    drawWithCache {
        val path = Path().apply { addOutline(shape.createOutline(size, layoutDirection, this@drawWithCache)) }
        onDrawWithContent { clipPath(path) { this@onDrawWithContent.drawContent() } }
    }

/** Main's 16dp slot for a row's end glyph, empty on a row that keeps the column ([chevronSpace]). */
private val END_SLOT = 16.dp

/** Main's `gap-3` between a row's title and the value at its end. */
private val VALUE_GAP = 12.dp

/**
 * Main's title row: the title keeps 6rem beside a value, and words narrower than 11rem stack. Counted in the body's
 * text size, as a rem is, since Android grows a large sp, such as 96sp, far less than the 16sp words it holds.
 */
private val REM = 16.sp
private const val TITLE_BASIS_REMS = 6
private const val STACKED_REMS = 11

/** E5: beside three lines or more, a row's mark goes with the first. */
private const val THREE_LINES = 3

/** Between a row's first line and its [ListRow] footer, and between the footer's own lines. */
private val FOOTER_GAP = 8.dp

/** Main's `gap-3` between a row's mark and its words. */
private val LEADING_GAP = 12.dp

/** How far a mark sits toward the row's start from its slot, so its ink lines up with the words on that edge. */
private val MARK_NUDGE = 2.dp

/**
 * Moves a glyph in its slot by [nudge] toward the row's start, where its drawn margin would leave its ink short of the
 * edge; a picture wider than the slot fills its box to the edge, so it stays on the column's edge.
 */
private fun Modifier.glyphNudge(
    slot: Dp,
    nudge: Dp,
): Modifier =
    layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        val shift = if (placeable.width <= slot.roundToPx()) nudge.roundToPx() else 0
        layout(placeable.width, placeable.height) { placeable.placeRelative(-shift, 0) }
    }

/** Main's `min-h-11` row, raised to Android's 48dp touch target. */
private val MIN_HEIGHT = 48.dp

/** How far the learner's row's `muted` reaches past the words, and how far it stays off the hairlines. */
private val HIGHLIGHT_OUTSET = 10.dp
private val HIGHLIGHT_INSET = 2.dp

/** Main's 11dp above and below a row's words, less the highlight's inset. */
private val ROW_PADDING = 11.dp
private val WORDS_PADDING = ROW_PADDING - HIGHLIGHT_INSET

private const val DISABLED_ALPHA = 0.5f
