package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.MeasurePolicy
import androidx.compose.ui.layout.MeasureResult
import androidx.compose.ui.layout.MeasureScope
import androidx.compose.ui.node.ModifierNodeElement
import androidx.compose.ui.node.ParentDataModifierNode
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.ui.scaffold.BAR_GAP
import com.zoonk.android.ui.scaffold.isOnBookPage
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.spreadShows
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo

/**
 * Main's `TaskActionBar`: as wide as the task's column ([taskColumn]) on a narrow layout, across it on a wide one
 * ([isWideLayout]), its lines at the end. A spread docks it on the page after its split, where it
 * leans toward the split as that page's column does, so it stays under what it acts on.
 */
@Composable
fun TaskActionBar(content: @Composable ColumnScope.() -> Unit) {
    val wide = isWideLayout()
    Box(Modifier.fillMaxWidth(), contentAlignment = if (spreadShows()) Alignment.TopStart else Alignment.Center) {
        CompositionLocalProvider(LocalButtonSize provides ButtonSize.Large) {
            Column(
                if (wide) Modifier.fillMaxWidth() else Modifier.taskBarColumn(),
                verticalArrangement = Arrangement.spacedBy(BAR_GAP),
                horizontalAlignment = if (wide) Alignment.End else Alignment.Start,
                content = content,
            )
        }
    }
}

/**
 * Main's `TaskActions` (`BottomBarActions`, `bar-actions`): [back] at the start and the main action after the others, followed
 * only by the buddy's ask. On a phone or a book's page, the main action shares its line with icon buttons. Other labeled
 * buttons fill their own lines above it, in order. Two labeled buttons can share a line while their labels fit.
 * Where the bar has room (a tablet, a tablet's page
 * in a spread, a wide window), each keeps its own width, [back] at the start and the rest at the end, the main action at
 * least [MAIN_ACTION_WIDTH]. The bar's measured width decides, never the window's. The buddy's [ask] is the bar's last item on
 * every bar, at its end, after the main action, and alone it still holds the end, so no screen places it.
 */
@Composable
fun TaskActions(
    back: (@Composable () -> Unit)? = null,
    ask: (@Composable () -> Unit)? = null,
    content: @Composable (main: Modifier) -> Unit,
) {
    CompositionLocalProvider(LocalInTaskActions provides true) {
        Layout(
            content = {
                if (back != null) Box(Modifier.barItem(BarRole.Start), propagateMinConstraints = true) { back() }
                content(Modifier.barItem(BarRole.Main))
                if (ask != null) Box(Modifier.barItem(BarRole.Ask), propagateMinConstraints = true) { ask() }
            },
            modifier = Modifier.fillMaxWidth(),
            measurePolicy = BarActionsPolicy,
        )
    }
}

/** How [TaskActions] lays out one of its buttons; a button with none is one of the others. */
private enum class BarRole { Start, Main, OwnLine, Ask, Icon }

internal fun Modifier.isTaskMain(): Boolean = any { it is BarItemElement && it.role == BarRole.Main }

internal fun Modifier.taskIcon(): Modifier = barItem(BarRole.Icon)

/** Adds [role] to the ones a button already has, so the main action can also take a line of its own ([taskOption]). */
private fun Modifier.barItem(role: BarRole): Modifier = this then BarItemElement(role)

private data class BarItemElement(
    val role: BarRole,
) : ModifierNodeElement<BarItemNode>() {
    override fun create() = BarItemNode(role)

    override fun update(node: BarItemNode) {
        node.role = role
    }
}

private class BarItemNode(
    var role: BarRole,
) : Modifier.Node(),
    ParentDataModifierNode {
    override fun Density.modifyParentData(parentData: Any?): Any = (parentData as? Set<*>).orEmpty() + role
}

private object BarActionsPolicy : MeasurePolicy {
    override fun MeasureScope.measure(
        measurables: List<Measurable>,
        constraints: Constraints,
    ): MeasureResult {
        // A buddy that isn't offered here draws nothing, so it takes no room and no gap.
        val shown =
            measurables.filter { measurable ->
                BarRole.Ask !in (measurable.parentData as? Set<*>).orEmpty() || measurable.maxIntrinsicWidth(Constraints.Infinity) > 0
            }
        val width = constraints.maxWidth
        val gap = BAR_GAP.roundToPx()
        val roomy = isRoomyBar(width.toDp())
        val mainMin = if (roomy) MAIN_ACTION_WIDTH.roundToPx() else 0
        val slots =
            shown.map { measurable ->
                val roles = (measurable.parentData as? Set<*>).orEmpty()
                val main = BarRole.Main in roles
                val label = measurable.maxIntrinsicWidth(Constraints.Infinity)
                val oneLine = (if (main) maxOf(label, mainMin) else label).coerceAtMost(width)
                val start = BarRole.Start in roles
                val ask = BarRole.Ask in roles
                BarSlot(
                    oneLine = oneLine,
                    main = main,
                    glyph = ask || BarRole.Icon in roles || (start && oneLine <= measurable.minIntrinsicHeight(oneLine)),
                    ownLine = BarRole.OwnLine in roles,
                    start = start,
                    ask = ask,
                )
            }
        val lines = barLines(slots, width, gap, roomy)
        val placed =
            lines.map { line ->
                fun measure(
                    index: Int,
                    size: Int,
                ) = shown[index].measure(Constraints(minWidth = size, maxWidth = size))

                val labeled =
                    line.associate { (index, size) ->
                        index to if (slots[index].glyph) null else measure(index, size)
                    }
                // Larger text grows the labeled buttons past a glyph's size, so the glyph takes their height.
                val tallest = labeled.values.maxOfOrNull { it?.height ?: 0 } ?: 0
                line.map { (index, size) ->
                    labeled[index] ?: if (tallest == 0) {
                        measure(index, size)
                    } else {
                        shown[index].measure(Constraints(minWidth = size, maxWidth = size, minHeight = tallest, maxHeight = tallest))
                    }
                }
            }
        val heights = placed.map { line -> line.maxOf { it.height } }

        return layout(width, heights.sum() + gap * (lines.size - 1).coerceAtLeast(0)) {
            var y = 0
            lines.forEachIndexed { index, line ->
                val row = placed[index]
                // Where the bar has room, the way back holds the start and the rest end on the bar's end.
                val starts = if (roomy) line.takeWhile { (slot) -> slots[slot].start }.size else row.size
                var x = 0
                row.forEachIndexed { at, placeable ->
                    if (at == starts) x = width - row.drop(at).sumOf { it.width } - gap * (row.size - at - 1)
                    // The buddy holds the bar's end, also on a line where nothing grows to reach it.
                    if (at == row.lastIndex && slots[line[at].first].ask) x = width - placeable.width
                    placeable.placeRelative(x, y + (heights[index] - placeable.height) / 2)
                    x += placeable.width + gap
                }
                y += heights[index] + gap
            }
        }
    }
}

/**
 * A button in a [TaskActions] row: its label's width on one line ([oneLine]), whether it's the main action, a glyph alone that
 * keeps its size, one that takes a line of its own on a phone ([taskOption]), or the way back that holds the start.
 */
internal data class BarSlot(
    val oneLine: Int,
    val main: Boolean = false,
    val glyph: Boolean = false,
    val ownLine: Boolean = false,
    val start: Boolean = false,
    val ask: Boolean = false,
)

/**
 * Each line's buttons by index and width. On a narrow bar, the main action takes the room left by the icons.
 */
internal fun barLines(
    slots: List<BarSlot>,
    width: Int,
    gap: Int,
    roomy: Boolean,
): List<List<Pair<Int, Int>>> {
    if (roomy) {
        val lines = mutableListOf<MutableList<Pair<Int, Int>>>()
        slots.forEachIndexed { index, slot ->
            val line = lines.lastOrNull()
            val item = index to slot.oneLine
            if (line != null && line.sumOf { it.second + gap } + slot.oneLine <= width) {
                line.add(item)
            } else {
                lines.add(mutableListOf(item))
            }
        }
        return lines
    }

    if (slots.size == 2 && slots.none { it.glyph || it.ownLine }) {
        val (first, second) = slots
        val free = width - first.oneLine - second.oneLine - gap
        if (free >= 0) {
            val firstShare =
                when {
                    first.main -> free
                    second.main -> 0
                    else -> (free + 1) / 2
                }
            return listOf(listOf(0 to first.oneLine + firstShare, 1 to second.oneLine + free - firstShare))
        }
    }

    val main = slots.indexOfLast { it.main && !it.ownLine }
    val (row, above) = slots.indices.partition { slots[it].glyph || it == main }
    val lines = above.map { listOf(it to width) }
    if (row.isEmpty()) return lines
    val icons = row.filter { slots[it].glyph }.sumOf { slots[it].oneLine }
    val free = width - icons - gap * (row.size - 1)
    if (free <= 0) {
        return lines + row.map { index -> listOf(index to if (slots[index].glyph) slots[index].oneLine else width) }
    }
    return lines + listOf(row.map { index -> index to if (slots[index].glyph) slots[index].oneLine else free })
}

/** True inside a [TaskActions], whose icons match the height of the labeled action beside them. */
internal val LocalInTaskActions = compositionLocalOf { false }

/** An action that takes a full line in [TaskActions] even next to just one other labeled button. */
fun Modifier.taskOption(): Modifier = barItem(BarRole.OwnLine)

/**
 * Main's `lg` for a task: an expanded window, where its actions line up at its end and what a phone
 * shows a step at a time shows at once, except on a book's page ([isOnBookPage]), which lays out as on a phone.
 */
@Composable
fun isWideLayout(): Boolean =
    windowAdaptiveInfo().windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_EXPANDED_LOWER_BOUND) && !isOnBookPage()

/** Main's `TASK_COLUMN_CLASS`: a task's one column, centered at a readable measure with the page’s margins. */
@Composable
fun Modifier.taskColumn(): Modifier {
    val margin = pageMargin()
    return widthIn(max = TASK_COLUMN_WIDTH).fillMaxWidth().layoutPageMargin(margin).padding(horizontal = margin)
}

/** [taskColumn] in a task's bottom bar, which keeps the column's sides itself: as wide as what the column holds. */
@Composable
fun Modifier.taskBarColumn(): Modifier = widthIn(max = TASK_COLUMN_WIDTH - pageMargin() * 2).fillMaxWidth()

internal val TASK_COLUMN_WIDTH = 640.dp
private val MAIN_ACTION_WIDTH = 160.dp

/** Whether a bar [width] wide has room for its main action at its end at its own width: wider than any phone's or book page's bar (about 400dp), narrower than a tablet's page in a spread. */
fun isRoomyBar(width: Dp): Boolean = width >= ROOMY_BAR_WIDTH

private val ROOMY_BAR_WIDTH = 480.dp
