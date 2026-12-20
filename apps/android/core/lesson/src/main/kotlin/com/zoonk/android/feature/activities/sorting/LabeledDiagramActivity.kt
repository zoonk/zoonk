package com.zoonk.android.feature.activities.sorting

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.boundsInParent
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityCanvasLabel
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
import com.zoonk.android.feature.activities.rememberWork
import com.zoonk.android.feature.activities.seededShuffle
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.components.wrappedLine
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentLabeledDiagramValue as LabeledDiagramContent

val labeledDiagramRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { LabeledDiagramActivity(it) },
        explain = ActivityExplain({ diagramMixUps(it).isNotEmpty() }) { LabeledDiagramExplain(it) },
    )

private enum class SpotState { Empty, Filled, Active, Right, Wrong }

@Composable
private fun LabeledDiagramActivity(props: ActivityProps) {
    val parts = (props.content as LabeledDiagramContent).value.fields.parts
    if (props.isExploring) DiagramKey(diagramSlots(parts.map { it.label })) else DiagramBoard(props)
}

@Composable
private fun DiagramKey(slots: List<DiagramSlot>) {
    val label = stringResource(R.string.activities_sorting_what_each_number_shows)
    ActivityCanvas {
        Column(Modifier.semantics { contentDescription = label }, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            slots.forEach { slot ->
                val description = stringResource(R.string.activities_sorting_spot_named, slot.number, slot.label)
                Row(
                    Modifier.heightIn(min = 32.dp).clearAndSetSemantics { contentDescription = description },
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SpotNumber(slot.number, SpotState.Filled)
                    Text(slot.label, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium))
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DiagramBoard(props: ActivityProps) {
    val fields = (props.content as LabeledDiagramContent).value.fields
    val slots = remember(fields) { diagramSlots(fields.parts.map { it.label }) }
    val names =
        remember(fields) { seededShuffle(fields.parts.map { it.label } + fields.distractors, fields.parts.joinToString(",") { it.part }) }
    var placements by rememberWork("placements") { mutableStateOf(props.answer.assignmentPairs.orEmpty()) }
    var activeKey by rememberWork("activeKey") { mutableStateOf(nextEmptySlot(slots, null, placements)) }
    var announcement by remember { mutableStateOf("") }
    val focus = remember(names) { names.associateWith { FocusRequester() } }
    val resources = LocalResources.current
    val editable = !props.isChecked && !props.isLocked
    val active = slots.firstOrNull { it.key == activeKey }?.takeIf { !props.isChecked }

    fun update(
        next: Map<String, String>,
        after: String?,
    ) {
        placements = next
        activeKey = nextEmptySlot(slots, after, next)
        props.onAnswerChange(diagramAnswer(slots, next))
    }

    fun place(
        name: String,
        key: String,
    ) {
        if (!editable || slots.none { it.key == key }) return
        val bank = unplacedNames(names, placements)
        update(placeName(placements, key, name), key)
        announcement = resources.getString(R.string.activities_sorting_name_on_spot, name, key)
        val at = bank.indexOf(name)
        (bank.getOrNull(at + 1) ?: bank.getOrNull(at - 1))?.let { focus[it]?.requestFocus() }
    }

    fun select(key: String) {
        if (!editable) return
        val name = placements[key]
        activeKey = key
        if (name == null) return
        val next = placements - key
        placements = next
        props.onAnswerChange(diagramAnswer(slots, next))
        announcement = resources.getString(R.string.activities_sorting_name_taken_off, name)
    }

    val dragDrop = rememberActivityDragDrop { name, target -> place(name, target) }

    ActivityDragDrop(dragDrop) {
        ActivityCanvas(gap = 16.dp) {
            val bank = unplacedNames(names, placements)
            // Checked, the names left over stay where they were, dimmed, so the spots under them hold still.
            if (bank.isNotEmpty()) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    val hint =
                        active?.let { stringResource(R.string.activities_sorting_tap_a_name, it.number) }
                            ?: stringResource(R.string.activities_sorting_every_spot_named)
                    val extra =
                        fields.distractors.size.takeIf { it > 0 }?.let {
                            pluralStringResource(R.plurals.activities_sorting_names_dont_belong, it, it)
                        }
                    ActivityCanvasLabel(
                        listOfNotNull(hint, extra).joinToString(" "),
                        Modifier.then(if (props.isChecked) Modifier.reservesRoom() else Modifier),
                    )
                    val namesLabel =
                        stringResource(
                            if (props.isChecked) R.string.activities_sorting_names_left_over else R.string.activities_sorting_names,
                        )
                    FlowRow(
                        Modifier.semantics { contentDescription = namesLabel },
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        bank.forEach { name ->
                            if (props.isChecked) {
                                LeftOverName(name)
                                return@forEach
                            }
                            NameChip(
                                name = name,
                                activeNumber = active?.number,
                                enabled = editable,
                                dragDrop = dragDrop,
                                actions = slots.map { stringResource(R.string.activities_sorting_put_on_spot, name, it.number) to it.key },
                                onPlace = { active?.let { place(name, it.key) } },
                                modifier = Modifier.focusRequester(focus.getValue(name)),
                            )
                        }
                    }
                }
            }

            val spotsLabel = stringResource(R.string.activities_sorting_spots_to_label)
            Column(Modifier.semantics { contentDescription = spotsLabel }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                slots.forEach { slot ->
                    if (props.isChecked) {
                        CheckedSlot(slot, placements[slot.key])
                    } else {
                        SlotButton(
                            slot = slot,
                            name = placements[slot.key],
                            isActive = active?.key == slot.key,
                            enabled = editable,
                            dragDrop = dragDrop,
                            onSelect = { select(slot.key) },
                        )
                    }
                }
            }
        }
        ActivityAnnouncement(announcement)
    }
}

@Composable
private fun NameChip(
    name: String,
    activeNumber: Int?,
    enabled: Boolean,
    dragDrop: ActivityDragDropState,
    actions: List<Pair<String, String>>,
    onPlace: () -> Unit,
    modifier: Modifier,
) {
    val label = activeNumber?.let { stringResource(R.string.activities_sorting_put_on_spot, name, it) } ?: name
    val colors = MaterialTheme.colorScheme
    val placeable = activeNumber != null
    val shape = RoundedCornerShape(ZoonkRadius.lg)
    Row(
        modifier
            .activityDraggable(dragDrop, name, enabled, shape, actions)
            .heightIn(min = 48.dp)
            .clip(shape)
            .background(MaterialTheme.colorScheme.surface)
            .border(1.dp, if (placeable) colors.outline else colors.outlineVariant, shape)
            .clickable(enabled = enabled && placeable, role = Role.Button, onClick = onPlace)
            .semantics { contentDescription = label }
            .padding(start = 10.dp, end = 14.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            painterResource(R.drawable.ic_drag_indicator),
            contentDescription = null,
            modifier = Modifier.size(16.dp),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            name,
            color = if (placeable) colors.onSurface else colors.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
        )
    }
}

/** A name no spot took, once checked: the chip's size, without its handle. */
@Composable
private fun LeftOverName(name: String) {
    Box(
        Modifier
            .heightIn(
                min = 48.dp,
            ).background(
                MaterialTheme.colorScheme.surfaceContainer,
                RoundedCornerShape(ZoonkRadius.lg),
            ).padding(horizontal = LEFT_OVER_PADDING),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            name,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
        )
    }
}

@Composable
private fun SlotButton(
    slot: DiagramSlot,
    name: String?,
    isActive: Boolean,
    enabled: Boolean,
    dragDrop: ActivityDragDropState,
    onSelect: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val accent = MaterialTheme.zoonk.vizAccent
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val isOver = dragDrop.overId == slot.key
    val label =
        if (name == null) {
            stringResource(R.string.activities_sorting_spot_empty, slot.number)
        } else {
            stringResource(R.string.activities_sorting_spot_named, slot.number, name)
        }

    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .activityDropTarget(dragDrop, slot.key, enabled)
            .clip(shape)
            .background(
                when {
                    isActive || isOver -> MaterialTheme.zoonk.vizAccentSoft.copy(alpha = ACTIVE_FILL)
                    name != null -> colors.surface
                    else -> Color.Transparent
                },
            ).then(
                when {
                    isActive || isOver -> Modifier.border(2.dp, accent, shape)
                    name == null -> Modifier.dashedOutline(colors.outline)
                    else -> Modifier.border(1.dp, colors.outline, shape)
                },
            ).selectable(selected = isActive, enabled = enabled, role = Role.Button, onClick = onSelect)
            .semantics { contentDescription = label }
            .padding(horizontal = 10.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        SpotNumber(
            slot.number,
            if (isActive) {
                SpotState.Active
            } else if (name == null) {
                SpotState.Empty
            } else {
                SpotState.Filled
            },
        )
        if (name != null) {
            Text(name, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium))
            Icon(
                painterResource(R.drawable.ic_close),
                contentDescription = null,
                modifier = Modifier.size(16.dp),
                tint = colors.onSurfaceVariant,
            )
        } else if (isActive) {
            Text(
                stringResource(R.string.activities_sorting_pick_a_name),
                color = colors.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

/** A spot once checked, the size it had as a button: the learner's wrong name struck through beside the right one. */
@Composable
private fun CheckedSlot(
    slot: DiagramSlot,
    name: String?,
) {
    val colors = MaterialTheme.colorScheme
    val right = name == slot.label
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val description =
        if (right) {
            stringResource(R.string.activities_sorting_spot_named, slot.number, slot.label)
        } else {
            listOf(
                stringResource(R.string.activities_sorting_spot_named, slot.number, name.orEmpty()),
                stringResource(R.string.activities_correct_answer, slot.label),
            ).joinToString(". ")
        }

    val tone = answerTone(picked = true, result = if (right) AnswerResult.Right else AnswerResult.Wrong)
    val density = LocalDensity.current
    val lines = remember { CorrectionLines() }
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .clip(shape)
            .background(tone.container)
            .border(tone.border, shape)
            .wrappedLine { with(density) { lines.added().toDp().value } }
            .clearAndSetSemantics { contentDescription = description }
            .padding(horizontal = 10.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        run {
            SpotNumber(slot.number, if (right) SpotState.Right else SpotState.Wrong)
            if (right) {
                Text(slot.label, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium))
                Icon(
                    painterResource(R.drawable.ic_check),
                    contentDescription = null,
                    modifier = Modifier.size(16.dp),
                    tint = colors.tertiary,
                )
            } else {
                FlowRow(
                    Modifier.weight(1f),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    name?.let {
                        WholeWordsText(
                            it,
                            MaterialTheme.typography.bodyMedium.copy(textDecoration = TextDecoration.LineThrough),
                            Modifier.onPlaced { placed -> lines.struck = placed.boundsInParent() },
                            color = colors.onSurfaceVariant,
                        )
                    }
                    WholeWordsText(
                        slot.label,
                        MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                        Modifier.onPlaced { placed -> lines.right = placed.boundsInParent() },
                        color = colors.onTertiaryContainer,
                    )
                }
            }
        }
    }
}

/** Why each name the learner mixed up belongs on the other spot. */
@Composable
private fun LabeledDiagramExplain(checked: ActivityChecked) {
    val colors = MaterialTheme.colorScheme
    ExplainLines {
        diagramMixUps(checked).forEach { mixUp ->
            val description =
                listOf(
                    stringResource(R.string.activities_sorting_spot_named, mixUp.slot.number, mixUp.placed),
                    stringResource(R.string.activities_correct_answer, mixUp.slot.label),
                ).joinToString(". ")
            ExplainLine(
                Modifier.clearAndSetSemantics { contentDescription = "$description. ${mixUp.feedback}" },
                lead = { SpotNumber(mixUp.slot.number, SpotState.Wrong) },
                note = { Text(mixUp.feedback) },
            ) {
                Text(
                    buildAnnotatedString {
                        withStyle(
                            SpanStyle(
                                color = colors.onSurfaceVariant,
                                fontWeight = FontWeight.Normal,
                                textDecoration = TextDecoration.LineThrough,
                            ),
                        ) {
                            append(mixUp.placed)
                        }
                        append(" ")
                        append(mixUp.slot.label)
                    },
                )
            }
        }
    }
}

private class DiagramMixUp(
    val slot: DiagramSlot,
    val placed: String,
    val feedback: String,
)

internal fun LabeledDiagramContent.mistakeReason(placements: Map<String, String>): String? = mixUps(placements).firstOrNull()?.feedback

private fun diagramMixUps(checked: ActivityChecked): List<DiagramMixUp> =
    (checked.content as LabeledDiagramContent).mixUps(checked.answer.assignmentPairs.orEmpty())

private fun LabeledDiagramContent.mixUps(placements: Map<String, String>): List<DiagramMixUp> {
    val fields = value.fields
    val mixUps = fields.mixUps.map { it.feedback to it.labels }
    return diagramSlots(fields.parts.map { it.label }).mapNotNull { slot ->
        val placed = placements[slot.key] ?: return@mapNotNull null
        mixUpFeedback(slot.label, placed, mixUps)?.let { DiagramMixUp(slot, placed, it) }
    }
}

@Composable
private fun SpotNumber(
    number: Int,
    state: SpotState,
) {
    val colors = MaterialTheme.colorScheme
    val accent = MaterialTheme.zoonk.vizAccent
    val (fill, ink) =
        when (state) {
            SpotState.Empty -> colors.surface to colors.onSurface
            SpotState.Filled -> colors.onSurface to colors.surface
            SpotState.Active -> accent to colors.surface
            SpotState.Right -> colors.tertiary to colors.onTertiary
            SpotState.Wrong -> colors.error to colors.onError
        }
    Box(
        Modifier
            .defaultMinSize(SPOT, SPOT)
            .background(fill, CircleShape)
            .then(
                if (state ==
                    SpotState.Empty
                ) {
                    Modifier.border(2.dp, colors.onSurface.copy(alpha = EMPTY_RING), CircleShape)
                } else {
                    Modifier
                },
            ),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            "$number",
            Modifier.padding(horizontal = 4.dp),
            color = ink,
            style =
                MaterialTheme.typography.labelSmall
                    .withTabularFigures()
                    .copy(fontWeight = FontWeight.SemiBold),
        )
    }
}

private const val ACTIVE_FILL = 0.4f

/** Half of a name chip's handle, its gaps and its end padding, so a name left over keeps its chip's width. */
private val LEFT_OVER_PADDING = 23.dp
private const val EMPTY_RING = 0.7f
private val SPOT = 24.dp

/** Where a wrong spot's struck name and its correction sit in their row, for [wrappedLine]. */
private class CorrectionLines {
    var struck: Rect? = null
    var right: Rect? = null

    /** The correction's line and the gap above it when it starts under the struck name, in pixels. */
    fun added(): Float {
        val struck = struck ?: return 0f
        val right = right ?: return 0f
        return if (right.top >= struck.bottom - 1f) right.bottom - struck.bottom else 0f
    }
}
