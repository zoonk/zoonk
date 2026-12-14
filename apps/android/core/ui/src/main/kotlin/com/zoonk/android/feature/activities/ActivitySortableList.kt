package com.zoonk.android.feature.activities

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawOutline
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.LookaheadScope
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CollectionInfo
import androidx.compose.ui.semantics.CollectionItemInfo
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.collectionInfo
import androidx.compose.ui.semantics.collectionItemInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.zoonk.android.R
import com.zoonk.android.feature.activities.sorting.StepResult
import com.zoonk.android.feature.questions.spokenItemLine
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.theme.ZoonkRadius
import kotlin.math.abs

data class SortableItem(
    val id: String,
    val label: String,
)

/**
 * Main's `ActivitySortableList`: rows the learner puts in order. A finger holds a row to lift it
 * and a mouse drags it. With a keyboard, Space or Enter lifts the focused row, the arrows move it,
 * Space or Enter drops it and Escape puts it back. TalkBack moves a row with its actions. Once checked ([sorted]) nothing moves
 * them, and they slide where they belong.
 */
@Composable
fun ActivitySortableList(
    items: List<SortableItem>,
    label: String,
    onReorder: (List<String>) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    sorted: List<StepResult>? = null,
    row: @Composable RowScope.(SortableItem, Int) -> Unit,
) {
    val movable = enabled && sorted == null
    val revealed = !sorted.isNullOrEmpty()
    val title = if (revealed) stringResource(R.string.activities_sorting_right_order) else label
    val resources = LocalResources.current
    val haptics = LocalHapticFeedback.current
    val gap = with(LocalDensity.current) { GAP.toPx() }
    val tops = remember { HashMap<String, Float>() }
    val heights = remember { HashMap<String, Float>() }
    var dragged by remember { mutableStateOf<String?>(null) }
    var grab by remember { mutableFloatStateOf(0f) }
    var dragOffset by remember { mutableFloatStateOf(0f) }
    var keyed by remember { mutableStateOf<KeyboardMove?>(null) }
    var announcement by remember { mutableStateOf("") }
    val ids = items.map { it.id }
    val labelOf = { id: String -> items.firstOrNull { it.id == id }?.label.orEmpty() }

    fun target(): Int? {
        val id = dragged ?: return null
        val center = (tops[id] ?: return null) + (heights[id] ?: 0f) / 2 + dragOffset
        return ids.indices.minByOrNull { abs((tops[ids[it]] ?: 0f) + (heights[ids[it]] ?: 0f) / 2 - center) }
    }

    fun drop(
        id: String,
        to: Int,
    ) {
        val from = ids.indexOf(id)
        if (from != to) onReorder(ids.toMutableList().apply { add(to, removeAt(from)) })
        announcement = resources.getString(R.string.activities_sortable_dropped, labelOf(id), to + 1)
    }

    fun onKey(
        id: String,
        event: KeyEvent,
    ): Boolean {
        val move = keyed
        if (event.type != KeyEventType.KeyDown || (move != null && move.id != id)) return false
        when {
            move == null -> {
                if (event.key !in LIFT_KEYS) return false
                keyed = KeyboardMove(id, ids)
                announcement = resources.getString(R.string.activities_sortable_picked_up, labelOf(id), ids.indexOf(id) + 1)
            }

            event.key in LIFT_KEYS -> {
                keyed = null
                drop(id, move.order.indexOf(id))
            }

            event.key == Key.Escape -> {
                keyed = null
                announcement = resources.getString(R.string.activities_sortable_stopped, labelOf(id))
            }

            event.key == Key.DirectionUp || event.key == Key.DirectionDown -> {
                val at = move.order.indexOf(id)
                val next = (at + if (event.key == Key.DirectionUp) -1 else 1).coerceIn(0, ids.lastIndex)
                keyed = move.copy(order = move.order.toMutableList().apply { add(next, removeAt(at)) })
                announcement = resources.getString(R.string.activities_sortable_over, labelOf(id), next + 1)
            }

            else -> {
                return false
            }
        }
        return true
    }

    val dragTarget = target()
    val draggedFrom = dragged?.let(ids::indexOf) ?: -1
    val room = (dragged?.let(heights::get) ?: 0f) + gap

    Box(modifier) {
        LookaheadScope {
            Column(
                Modifier.semantics {
                    contentDescription = title
                    collectionInfo = CollectionInfo(rowCount = items.size, columnCount = 1)
                },
                verticalArrangement = Arrangement.spacedBy(GAP),
            ) {
                val shownIds =
                    when {
                        revealed -> sorted.map { it.id }
                        movable -> keyed?.order ?: ids
                        else -> ids
                    }
                shownIds.forEachIndexed { index, id ->
                    val result = sorted?.getOrNull(index)
                    val item = items.firstOrNull { it.id == id } ?: return@forEachIndexed
                    key(id) {
                        val from = ids.indexOf(id)
                        val shift =
                            when {
                                dragTarget == null || id == dragged -> 0f
                                from in (draggedFrom + 1)..dragTarget -> -room
                                from in dragTarget until draggedFrom -> room
                                else -> 0f
                            }
                        val shown by animateFloatAsState(shift, if (dragged == null) snap() else tween(SHIFT_MILLIS), label = "shift")
                        val lifted = movable && (id == dragged || keyed?.id == id)
                        var focused by remember { mutableStateOf(false) }
                        val moves =
                            listOfNotNull(
                                CustomAccessibilityAction(resources.getString(R.string.activities_sortable_move_up)) {
                                    true.also { drop(id, index - 1) }
                                }.takeIf { index > 0 },
                                CustomAccessibilityAction(resources.getString(R.string.activities_sortable_move_down)) {
                                    true.also { drop(id, index + 1) }
                                }.takeIf { index < ids.lastIndex },
                            )
                        val handling =
                            if (movable) {
                                Modifier
                                    .pointerInput(id, ids) {
                                        detectLift(
                                            onLift = {
                                                haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                                                grab = it.y
                                                dragOffset = 0f
                                                dragged = id
                                            },
                                            onMove = { dragOffset = it.y - grab },
                                            onEnd = { drops ->
                                                val to = target()
                                                dragged = null
                                                dragOffset = 0f
                                                if (drops && to != null) drop(id, to)
                                            },
                                        )
                                    }.onFocusChanged {
                                        focused = it.isFocused
                                        if (!it.isFocused && keyed?.id == id) keyed = null
                                    }.onKeyEvent { onKey(id, it) }
                                    .focusable()
                            } else {
                                Modifier
                            }

                        val semantics =
                            if (movable) {
                                Modifier.semantics(mergeDescendants = true) {
                                    collectionItemInfo = CollectionItemInfo(index, 1, 0, 1)
                                    customActions = moves
                                }
                            } else {
                                val place = stepLabel(index + 1, result?.learnerPosition)
                                val spoken = spokenItemLine(item.label)
                                Modifier.clearAndSetSemantics {
                                    collectionItemInfo = CollectionItemInfo(index, 1, 0, 1)
                                    contentDescription = "$place $spoken"
                                }
                            }

                        SortableRow(
                            lifted = lifted,
                            focused = focused,
                            look =
                                when {
                                    result == null -> RowLook.Plain
                                    result.position == result.learnerPosition -> RowLook.Right
                                    else -> RowLook.Moved
                                },
                            lead = { if (movable) DragHandle() else StepMark(index + 1, result) },
                            modifier =
                                Modifier
                                    .slideToPlace(this@LookaheadScope, slide = revealed)
                                    .onGloballyPositioned {
                                        tops[id] = it.positionInParent().y
                                        heights[id] = it.size.height.toFloat()
                                    }.then(handling)
                                    .zIndex(if (lifted) 1f else 0f)
                                    .graphicsLayer { translationY = if (id == dragged) dragOffset else shown }
                                    .then(semantics),
                        ) { row(item, index) }
                    }
                }
            }
        }
        if (movable) ActivityAnnouncement(announcement)
    }
}

private data class KeyboardMove(
    val id: String,
    val order: List<String>,
)

private enum class RowLook { Plain, Right, Moved }

@Composable
private fun SortableRow(
    lifted: Boolean,
    focused: Boolean,
    look: RowLook,
    lead: @Composable () -> Unit,
    modifier: Modifier,
    content: @Composable RowScope.() -> Unit,
) {
    val shape = RoundedCornerShape(ZoonkRadius.option)
    val colors = MaterialTheme.colorScheme
    // The handle reserves both numbers so the list stays the same height when the steps move.
    val type = MaterialTheme.typography
    val leadHeight =
        with(LocalDensity.current) {
            type.labelSmall.lineHeight.toDp() + type.labelLarge.lineHeight.toDp()
        }
    val textInset = with(LocalDensity.current) { (leadHeight - type.bodyMedium.lineHeight.toDp()) / 2 }
    val right = answerTone(picked = false, result = AnswerResult.Right)
    val line =
        when {
            look == RowLook.Right -> Modifier.border(right.border, shape)
            look == RowLook.Moved -> Modifier.dashedOutline(colors.tertiary, shape)
            lifted || focused -> Modifier.border(2.dp, colors.primary, shape)
            else -> Modifier.border(1.dp, colors.outline, shape)
        }
    val fill =
        when {
            look == RowLook.Right -> right.container
            lifted -> colors.surface
            else -> Color.Transparent
        }

    Row(
        modifier
            .fillMaxWidth()
            .graphicsLayer {
                shadowElevation = if (lifted) LIFTED_ELEVATION.toPx() else 0f
                this.shape = shape
            }.clip(shape)
            .background(fill)
            .then(line)
            .heightIn(min = 48.dp)
            .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Box(
            Modifier.widthIn(min = ORDER_MARK_SIZE * glyphScale()).heightIn(min = leadHeight),
            contentAlignment = Alignment.Center,
        ) { lead() }
        Row(
            Modifier.weight(1f).padding(vertical = textInset),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            content = content,
        )
    }
}

@Composable
private fun DragHandle() {
    MarkIcon(
        R.drawable.ic_drag_indicator,
        size = ORDER_MARK_SIZE,
        tint = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

/** Main's `ACTIVITY_LINE_CLASS.missed`: a dashed line inside the row's edge, for a piece that's right only after it moved. */
private fun Modifier.dashedOutline(
    color: Color,
    shape: Shape,
): Modifier =
    drawWithContent {
        drawContent()
        val width = MISSED_LINE.toPx()
        val inset = width / 2
        val outline = shape.createOutline(Size(size.width - width, size.height - width), layoutDirection, this)
        val dashes = PathEffect.dashPathEffect(floatArrayOf(MISSED_DASH.toPx(), MISSED_DASH.toPx()))
        translate(inset, inset) { drawOutline(outline, color, style = Stroke(width, pathEffect = dashes)) }
    }

internal val ORDER_MARK_SIZE = 16.dp
private val MISSED_LINE = 2.dp
private val MISSED_DASH = 6.dp

private val GAP = 8.dp
private val LIFT_KEYS = setOf(Key.Spacebar, Key.Enter, Key.NumPadEnter, Key.DirectionCenter)
private const val SHIFT_MILLIS = 150
