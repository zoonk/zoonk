package com.zoonk.android.feature.activities.sorting

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.activities.ActivityBadge
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityCanvasHeader
import com.zoonk.android.feature.activities.ActivityChecked
import com.zoonk.android.feature.activities.ActivityDragDrop
import com.zoonk.android.feature.activities.ActivityDragDropState
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.ExplainLine
import com.zoonk.android.feature.activities.ExplainLines
import com.zoonk.android.feature.activities.activityDraggable
import com.zoonk.android.feature.activities.activityDropTarget
import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.feature.activities.rememberActivityDragDrop
import com.zoonk.android.feature.activities.seededShuffle
import com.zoonk.android.ui.components.AnswerOption
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.richtext.parseRichInline
import com.zoonk.android.ui.richtext.richText
import com.zoonk.android.ui.richtext.toOneLine
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.PlayableLibraryStepActivityContentCategorizeFieldsGroupsInner
import com.zoonk.api.models.PlayableLibraryStepActivityContentCategorizeFieldsItemsInner
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCategorizeValue as CategorizeContent

private typealias Group = PlayableLibraryStepActivityContentCategorizeFieldsGroupsInner
private typealias Item = PlayableLibraryStepActivityContentCategorizeFieldsItemsInner

val categorizeRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { CategorizeActivity(it) },
        explain = ActivityExplain({ !it.isCorrect }) { CategorizeExplain(it) },
    )

/**
 * Main's categorize: the cards are dealt one at a time and each goes into a group with a tap or its
 * number key; Undo takes the last one back. Once every card is sorted, a card's menu moves it to
 * another group. The card in hand is always the first one without a group, so it's never stored.
 */
@Composable
private fun CategorizeActivity(props: ActivityProps) {
    val fields = (props.content as CategorizeContent).value.fields
    val groups = fields.groups
    val items = remember(fields) { seededShuffle(fields.items, fields.items.joinToString(" ") { it.id }) }
    val ids = items.map { it.id }
    var placements by rememberSaveable { mutableStateOf(props.answer.assignmentPairs.orEmpty()) }
    var history by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var announcement by remember { mutableStateOf("") }
    val resources = LocalResources.current
    val expected = props.expected.assignmentPairs.takeIf { props.isChecked }
    val unsorted = unplacedItems(items, placements) { it.id }
    val card = unsorted.firstOrNull()
    val sorted = items.size - unsorted.size
    val editable = !props.isChecked && !props.isLocked
    val focus = remember(groups.size, ids) { CategorizeFocus(groups.size, ids) }

    val cardNames = items.associate { it.id to spokenLine(it.text) }
    val groupNames = groups.associate { it.id to spokenLine(it.label) }

    fun place(next: Map<String, String>) {
        placements = next
        props.onAnswerChange(placementsAnswer(ids, next))
    }

    fun sort(group: Group): Boolean {
        // The state as it is now, not as this frame drew it, so two presses in one frame sort two cards.
        val item = unplacedItems(items, placements) { it.id }.firstOrNull()
        if (!editable || item == null) return false
        val next = placements + (item.id to group.id)
        place(next)
        history = history + item.id
        val name = cardNames.getValue(item.id)
        val groupName = groupNames.getValue(group.id)
        val following = unplacedItems(items, next) { it.id }.firstOrNull()
        announcement =
            if (following != null) {
                resources.getString(R.string.activities_sorting_is_in_next, name, groupName, cardNames.getValue(following.id))
            } else {
                // Compose can't move TalkBack's focus to the status line, so the status is said after the card.
                val placed = resources.getString(R.string.activities_sorting_is_in, name, groupName)
                "$placed ${resources.getString(R.string.activities_sorting_all_sorted)}"
            }
        if (following == null && (focus.inGroups || focus.onUndo)) focus.toStatusLine = true
        return true
    }

    fun undo() {
        val last = history.lastOrNull() ?: return
        if (!editable) return
        place(placements - last)
        history = history.dropLast(1)
        announcement = resources.getString(R.string.activities_sorting_took_back, cardNames.getValue(last))
        if (history.isEmpty() && focus.onUndo) focus.groups.first().requestFocus()
    }

    fun move(
        item: Item,
        group: Group,
    ) {
        if (!editable) return
        place(placements + (item.id to group.id))
        announcement = resources.getString(R.string.activities_sorting_is_in, cardNames.getValue(item.id), groupNames.getValue(group.id))
        focus.toMovedRow = item.id
    }

    val sortByKey by rememberUpdatedState { index: Int -> groups.getOrNull(index)?.let(::sort) == true }
    DisposableEffect(props.takeNumberKeys) {
        props.takeNumberKeys { sortByKey(it) }
        onDispose { props.takeNumberKeys(null) }
    }

    // A drop does what a tap or the menu does, and only for the card that was lifted: one sorted mid-drag by a key drops nowhere.
    fun drop(
        itemId: String,
        groupId: String,
    ) {
        val group = groups.firstOrNull { it.id == groupId } ?: return
        val inHand = unplacedItems(items, placements) { it.id }.firstOrNull()
        when {
            inHand != null -> if (inHand.id == itemId) sort(group)
            placements[itemId] != groupId -> items.firstOrNull { it.id == itemId }?.let { move(it, group) }
        }
    }

    val dragDrop = rememberActivityDragDrop(pointerOnly = true, onDrop = ::drop)
    // A lifted row's own group takes no drop, so it doesn't light up either.
    val liftedFrom = items.firstOrNull { dragDrop.isLifted(it.id) }?.let { placements[it.id] }

    fun isOver(group: Group) = dragDrop.overId == group.id && group.id != liftedFrom

    ActivityDragDrop(dragDrop) {
        ActivityCanvas {
            val right = expected?.let { pairs -> items.count { placements[it.id] == pairs[it.id] } }
            val statusStyle = MaterialTheme.typography.labelMedium.withTabularFigures()
            if (card != null && !props.isChecked) {
                var expanded by remember(card.id) { mutableStateOf(false) }
                Row(
                    Modifier.clickable(enabled = sorted > 0, role = Role.Button) { expanded = !expanded },
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Text(
                        pluralStringResource(R.plurals.activities_sorting_sorted_count, sorted, sorted, items.size),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = statusStyle,
                    )
                    if (sorted > 0) {
                        Icon(
                            painterResource(if (expanded) R.drawable.ic_expand_less else R.drawable.ic_expand_more),
                            contentDescription = null,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                }
                if (expanded) {
                    groups.forEach { group ->
                        val placed = items.filter { placements[it.id] == group.id }
                        if (placed.isNotEmpty()) {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                RichInlineText(group.label, style = MaterialTheme.typography.titleSmall)
                                placed.forEach { RichInlineText(it.text, style = MaterialTheme.typography.bodyMedium) }
                            }
                        }
                    }
                }
            } else {
                // The count holds the room of the other one too, at its widest, so a check that takes more lines moves nothing.
                Box {
                    Text(
                        if (right != null) {
                            pluralStringResource(R.plurals.activities_sorting_sorted_count, items.size, items.size, items.size)
                        } else {
                            pluralStringResource(R.plurals.activities_sorting_right_count, items.size, items.size, items.size)
                        },
                        Modifier.reservesRoom(),
                        style = statusStyle,
                    )
                    Text(
                        if (right != null) {
                            pluralStringResource(R.plurals.activities_sorting_right_count, right, right, items.size)
                        } else {
                            pluralStringResource(R.plurals.activities_sorting_sorted_count, sorted, sorted, items.size)
                        },
                        Modifier.focusRequester(focus.statusLine).focusable(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = statusStyle,
                    )
                }
            }
            if (card == null || props.isChecked) {
                groups.forEach { group ->
                    val others = groups.filter { it.id != group.id }
                    SortedGroup(
                        group,
                        items.filter { placements[it.id] == group.id },
                        over = isOver(group),
                        modifier = if (expected == null) Modifier.activityDropTarget(dragDrop, group.id) else Modifier,
                    ) { item ->
                        if (expected == null) {
                            MovableRow(
                                item = item,
                                others = others,
                                enabled = editable,
                                dragDrop = dragDrop,
                                onMove = { move(item, it) },
                                modifier = Modifier.focusRequester(focus.rows.getValue(item.id)),
                            )
                        } else {
                            val result = if (expected[item.id] == group.id) AnswerResult.Right else AnswerResult.Wrong
                            val correction = expected[item.id]?.takeIf { result == AnswerResult.Wrong }
                            CheckedRow(item, cardNames.getValue(item.id), result, others, correction, groupNames[correction])
                        }
                    }
                }
            } else {
                CardInHand(items, card, dragDrop, editable)
                ActivityCanvasHeader(
                    readout = {
                        UndoButton(
                            shown = history.isNotEmpty(),
                            enabled = editable,
                            onClick = ::undo,
                            modifier = Modifier.onFocusChanged { focus.onUndo = it.isFocused },
                        )
                    },
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        stringResource(R.string.activities_sorting_which_group),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
                Column(
                    Modifier.onFocusChanged { focus.inGroups = it.hasFocus },
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    groups.forEachIndexed { index, group ->
                        val inGroup = history.filter { placements[it] == group.id }
                        AnswerOption(
                            marker = index + 1,
                            picked = isOver(group),
                            result = null,
                            onClick = { sort(group) },
                            modifier = Modifier.focusRequester(focus.groups[index]).activityDropTarget(dragDrop, group.id),
                            enabled = editable,
                            role = Role.Button,
                        ) {
                            GroupToSort(
                                group = group,
                                latest = inGroup.lastOrNull()?.let { id -> items.first { it.id == id } },
                                others = (inGroup.size - 1).coerceAtLeast(0),
                            )
                        }
                    }
                }
            }
        }
    }
    ActivityAnnouncement(announcement)

    LaunchedEffect(focus.toStatusLine) {
        if (focus.toStatusLine) focus.statusLine.requestFocus()
        focus.toStatusLine = false
    }
    LaunchedEffect(focus.toMovedRow) {
        focus.toMovedRow?.let { focus.rows[it]?.requestFocus() }
        focus.toMovedRow = null
    }
}

/**
 * Where keyboard focus goes when what held it leaves the screen: from a group or Undo to the status line once
 * every card is sorted, from Undo to the first group once nothing is left to take back, and to a moved card's row.
 */
private class CategorizeFocus(
    groupCount: Int,
    ids: List<String>,
) {
    val groups = List(groupCount) { FocusRequester() }
    val rows = ids.associateWith { FocusRequester() }
    val statusLine = FocusRequester()
    var inGroups = false
    var onUndo = false
    var toStatusLine by mutableStateOf(false)
    var toMovedRow by mutableStateOf<String?>(null)
}

/**
 * Every card in one box, only the one in hand shown, so the box is as tall as the tallest card and the groups never move.
 * A long press lifts it onto a group; its grip says it moves.
 */
@Composable
private fun CardInHand(
    items: List<Item>,
    card: Item,
    dragDrop: ActivityDragDropState,
    enabled: Boolean,
) {
    val shape = RoundedCornerShape(ZoonkRadius.option)
    Row(
        Modifier
            .fillMaxWidth()
            .activityDraggable(dragDrop, card.id, enabled, shape)
            .clip(shape)
            .background(MaterialTheme.colorScheme.surface)
            .border(1.dp, MaterialTheme.colorScheme.outline, shape)
            .padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RowMark(R.drawable.ic_drag_indicator, MaterialTheme.colorScheme.onSurfaceVariant)
        Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
            items.forEach { item ->
                RichInlineText(
                    item.text,
                    if (item.id == card.id) Modifier else Modifier.reservesRoom(),
                    style = MaterialTheme.typography.titleMedium,
                )
            }
        }
    }
}

/** Undo keeps its room while there's nothing to take back, so it appearing moves nothing. */
@Composable
private fun UndoButton(
    shown: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    TextButton(
        onClick = onClick,
        modifier = if (shown) modifier else modifier.reservesRoom(),
        enabled = enabled && shown,
    ) {
        Icon(painterResource(R.drawable.ic_undo), contentDescription = null, modifier = Modifier.size(18.dp))
        Text(stringResource(R.string.activities_sorting_undo), Modifier.padding(start = 8.dp))
    }
}

/**
 * A group to sort into: its label and rule, then the card sorted into it last. That row keeps its
 * room while the group is empty, so its first card moves nothing under the thumb.
 */
@Composable
private fun GroupToSort(
    group: Group,
    latest: Item?,
    others: Int,
) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        RichInlineText(group.label, style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium))
        RichInlineText(group.rule, style = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant))
        Row(
            Modifier.padding(top = 8.dp).then(if (latest == null) Modifier.reservesRoom() else Modifier.clearAndSetSemantics {}),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (latest == null) {
                PreviewChip("")
            } else {
                PreviewChip(latest.text, Modifier.weight(1f, fill = false))
                if (others > 0) PreviewChip(stringResource(R.string.activities_sorting_more_count, others), muted = true)
            }
        }
    }
}

/** A card already in a group, in one line as the card shows it: the full text shows once every card is sorted. */
@Composable
private fun PreviewChip(
    text: String,
    modifier: Modifier = Modifier,
    muted: Boolean = false,
) {
    val shape = RoundedCornerShape(ZoonkRadius.sm)
    val style = MaterialTheme.typography.labelMedium
    RichInlineText(
        text,
        modifier
            .clip(shape)
            .background(MaterialTheme.colorScheme.surface)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
            .padding(horizontal = 8.dp, vertical = 3.dp),
        style =
            if (muted) {
                style.withTabularFigures().copy(color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                style.copy(color = MaterialTheme.colorScheme.onSurface)
            },
        maxLines = 1,
    )
}

/**
 * A group once every card is sorted: its label and rule over its cards, no longer a button. A row
 * dragged [over] it shows the picked look.
 */
@Composable
private fun SortedGroup(
    group: Group,
    cards: List<Item>,
    over: Boolean,
    modifier: Modifier,
    row: @Composable (Item) -> Unit,
) {
    val shape = RoundedCornerShape(ZoonkRadius.option)
    val tone = answerTone(picked = over, result = null)
    Column(
        modifier
            .fillMaxWidth()
            .clip(shape)
            .then(if (over) Modifier.background(tone.container).border(tone.border, shape) else Modifier),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        RichInlineText(
            group.label,
            Modifier.semantics(mergeDescendants = true) { heading() },
            style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium),
        )
        RichInlineText(group.rule, style = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant))
        if (cards.isEmpty()) {
            Text(
                stringResource(R.string.activities_sorting_no_cards),
                Modifier.padding(top = 10.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        } else {
            val listShape = RoundedCornerShape(ZoonkRadius.md)
            Column(
                Modifier
                    .padding(top = 12.dp)
                    .fillMaxWidth()
                    .clip(listShape)
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, MaterialTheme.colorScheme.outline, listShape),
            ) {
                cards.forEachIndexed { index, item ->
                    if (index > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    row(item)
                }
            }
        }
    }
}

/** A sorted card: a tap opens its "Move to" menu, and a long press lifts it onto another group. */
@Composable
private fun MovableRow(
    item: Item,
    others: List<Group>,
    enabled: Boolean,
    dragDrop: ActivityDragDropState,
    onMove: (Group) -> Unit,
    modifier: Modifier = Modifier,
) {
    var open by remember { mutableStateOf(false) }
    val shape = RoundedCornerShape(ZoonkRadius.md)
    // A row draws no surface of its own inside its list, and the lift draws the row's own drawing, so it takes the card's while lifted.
    val lifted =
        if (dragDrop.isLifted(item.id)) {
            Modifier.background(MaterialTheme.colorScheme.surface, shape).border(1.dp, MaterialTheme.colorScheme.outline, shape)
        } else {
            Modifier
        }

    Box {
        CardRow(
            item,
            modifier
                .activityDraggable(dragDrop, item.id, enabled, shape)
                .then(lifted)
                .clickable(enabled = enabled, role = Role.DropdownList) { open = true },
            others = others,
        ) {
            RowMark(R.drawable.ic_unfold_more, MaterialTheme.colorScheme.onSurfaceVariant)
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            Text(
                stringResource(R.string.activities_sorting_move_to),
                Modifier.padding(horizontal = 12.dp, vertical = 8.dp).semantics { heading() },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.labelMedium,
            )
            others.forEach { group ->
                DropdownMenuItem(
                    text = { RichInlineText(group.label) },
                    onClick = {
                        open = false
                        onMove(group)
                    },
                )
            }
        }
    }
}

@Composable
private fun CheckedRow(
    item: Item,
    spokenName: String,
    result: AnswerResult,
    others: List<Group>,
    correctGroup: String?,
    spokenGroup: String?,
) {
    val right = result == AnswerResult.Right
    val description =
        when {
            right -> stringResource(R.string.activities_sorting_right_group, spokenName)
            spokenGroup != null -> stringResource(R.string.activities_sorting_checked_group, spokenName, spokenGroup)
            else -> stringResource(R.string.activities_sorting_wrong_group, spokenName)
        }

    CardRow(
        item,
        Modifier
            .background(answerTone(picked = false, result = result).container)
            .clearAndSetSemantics { contentDescription = description },
        others = others,
        correction = correctGroup,
    ) {
        RowMark(
            if (right) R.drawable.ic_check else R.drawable.ic_close,
            if (right) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.error,
        )
    }
}

@Composable
private fun CardRow(
    item: Item,
    modifier: Modifier,
    others: List<Group>,
    correction: String? = null,
    trailing: @Composable () -> Unit,
) {
    val nameStyle = MaterialTheme.typography.bodyMedium
    val firstLine = with(LocalDensity.current) { nameStyle.lineHeight.toDp() }
    Row(
        modifier.fillMaxWidth().heightIn(min = 48.dp).padding(horizontal = 14.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.Top,
    ) {
        FlowRow(
            Modifier.weight(1f),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            RichInlineText(item.text, style = nameStyle)
            if (others.isNotEmpty()) {
                // The tallest possible correction holds the room before Check, including when a label wraps.
                Box {
                    val tint = MaterialTheme.colorScheme.tertiary
                    others.forEach { group ->
                        Row(
                            if (group.id == correction) Modifier else Modifier.reservesRoom(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RowMark(R.drawable.ic_arrow_forward, tint)
                            RichInlineText(group.label, style = MaterialTheme.typography.labelMedium.copy(color = tint))
                        }
                    }
                }
            }
        }
        Box(Modifier.heightIn(min = firstLine), contentAlignment = Alignment.Center) { trailing() }
    }
}

/** What TalkBack says for a card or a group's label: its words, with its math read out as the card shows it. */
@Composable
private fun spokenLine(text: String): String {
    val line = richText(remember(text) { parseRichInline(toOneLine(text)) })
    return line.spoken ?: line.text.text
}

/** A mark beside a card's text, growing with the text as the font gets larger. */
@Composable
private fun RowMark(
    @DrawableRes icon: Int,
    tint: Color,
) {
    Icon(
        painterResource(icon),
        contentDescription = null,
        modifier = Modifier.size(with(LocalDensity.current) { ROW_MARK.toDp() }),
        tint = tint,
    )
}

/** Main's `CategorizeExplain`: the group each misplaced card belongs in, and why. */
@Composable
private fun CategorizeExplain(checked: ActivityChecked) {
    val fields = (checked.content as CategorizeContent).value.fields
    val expected = checked.expected.assignmentPairs.orEmpty()
    val placements = checked.answer.assignmentPairs.orEmpty()
    ExplainLines {
        fields.items.filter { placements[it.id] != expected[it.id] }.forEach { item ->
            ExplainLine(note = { RichInlineText(item.why, style = LocalTextStyle.current) }) {
                RichInlineText(
                    stringResource(
                        R.string.activities_sorting_belongs_in,
                        item.text,
                        fields.groups
                            .firstOrNull { it.id == expected[item.id] }
                            ?.label
                            .orEmpty(),
                    ),
                    style = LocalTextStyle.current,
                )
            }
        }
    }
}

private val ROW_MARK = 16.sp
