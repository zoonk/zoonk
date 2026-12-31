package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.MeasurePolicy
import androidx.compose.ui.layout.MeasureResult
import androidx.compose.ui.layout.MeasureScope
import androidx.compose.ui.node.ModifierNodeElement
import androidx.compose.ui.node.ParentDataModifierNode
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.scaffold.BAR_GAP
import com.zoonk.android.ui.scaffold.LocalBarRoom
import com.zoonk.android.ui.scaffold.barKeepsOnlyMain
import com.zoonk.android.ui.scaffold.isOnBookPage
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.spreadShows

/**
 * Main's `TaskActionBar`: as wide as the task's column ([taskColumn]) on a narrow layout, across it on a wide one
 * ([isWideBar]), its lines at the end. A spread docks it on the page after its split, where it
 * leans toward the split as that page's column does, so it stays under what it acts on.
 */
@Composable
fun TaskActionBar(content: @Composable ColumnScope.() -> Unit) {
    val wide = isWideBar()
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
 * only by the buddy's ask. On a phone or a book's page, icons share the main action's line or sit together above it
 * when they would crowd its label. Other labels take their own lines above, but for a short one that asks to stay beside it
 * ([besideMain]). Two labels alone can share a line if they fit.
 * On a wide bar each keeps its own width, [back] at the start and the rest at the end, the main action at
 * least [MAIN_ACTION_WIDTH]. The buddy's [ask] holds the end of its line, even alone.
 */
@Composable
fun TaskActions(
    back: (@Composable () -> Unit)? = null,
    ask: (@Composable () -> Unit)? = null,
    content: @Composable (main: Modifier) -> Unit,
) {
    val quietLift = LocalBarRoom.current
    val onlyMain = barKeepsOnlyMain()
    CompositionLocalProvider(LocalInTaskActions provides true) {
        Layout(
            content = {
                if (back != null) Box(Modifier.barItem(BarRole.Start), propagateMinConstraints = true) { back() }
                content(Modifier.barItem(BarRole.Main))
                if (ask != null) Box(Modifier.barItem(BarRole.Ask), propagateMinConstraints = true) { ask() }
            },
            modifier = Modifier.fillMaxWidth(),
            measurePolicy =
                when {
                    isWideBar() -> {
                        BarActionsPolicy(BarLayout.Wide, onlyMain = onlyMain)
                    }

                    LocalStackedTaskActions.current -> {
                        BarActionsPolicy(BarLayout.Stacked, quietLift, onlyMain)
                    }

                    else -> {
                        BarActionsPolicy(BarLayout.Compact, quietLift, onlyMain)
                    }
                },
        )
    }
}

/**
 * Main's onboarding bar (`OnboardingActions`): on a phone or a book's page, every labeled action in the [TaskActions] inside
 * [content] takes its own line, the main one last. A wide bar keeps them side by side.
 */
@Composable
fun StackedTaskActions(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalStackedTaskActions provides true, content = content)
}

private val LocalStackedTaskActions = staticCompositionLocalOf { false }

/** How [TaskActions] lays out one of its buttons; a button with none is one of the others. */
private enum class BarRole { Start, Main, OwnLine, Beside, Ask, Icon, Quiet }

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

private enum class BarLayout { Compact, Stacked, Wide }

/**
 * A [QuietAction] alone on the first of a narrow bar's lines keeps its box to press but draws no edge, so its blank over and under
 * its words is all the room it needs: it rises by [quietLift], the bar's room over its buttons, and the line under it follows with
 * no gap, its words close and even between the two.
 */
private data class BarActionsPolicy(
    val arrangement: BarLayout,
    val quietLift: Dp = 0.dp,
    val onlyMain: Boolean = false,
) : MeasurePolicy {
    override fun MeasureScope.measure(
        measurables: List<Measurable>,
        constraints: Constraints,
    ): MeasureResult {
        val main = measurables.filter { BarRole.Main in (it.parentData as? Set<*>).orEmpty() }
        // A buddy that isn't offered here draws nothing, so it takes no room and no gap.
        val shown =
            main.takeIf { onlyMain && it.isNotEmpty() } ?: measurables.filter { measurable ->
                BarRole.Ask !in (measurable.parentData as? Set<*>).orEmpty() || measurable.maxIntrinsicWidth(Constraints.Infinity) > 0
            }
        val width = constraints.maxWidth
        val gap = BAR_GAP.roundToPx()
        val roomy = arrangement == BarLayout.Wide
        val mainMin = if (roomy) MAIN_ACTION_WIDTH.roundToPx() else 0
        val slots =
            shown.map { measurable ->
                val roles = (measurable.parentData as? Set<*>).orEmpty()
                val main = BarRole.Main in roles
                val label = measurable.maxIntrinsicWidth(Constraints.Infinity)
                val oneLine = (if (main) maxOf(label, mainMin) else label).coerceAtMost(width)
                val start = BarRole.Start in roles
                val ask = BarRole.Ask in roles
                val glyph = ask || BarRole.Icon in roles || (start && oneLine <= measurable.minIntrinsicHeight(oneLine))
                BarSlot(
                    oneLine = oneLine,
                    main = main,
                    glyph = glyph,
                    ownLine = BarRole.OwnLine in roles || (arrangement == BarLayout.Stacked && !glyph),
                    beside = BarRole.Beside in roles,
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
        val quietFirst = lines.size > 1 && lines[0].size == 1 && BarRole.Quiet in (shown[lines[0][0].first].parentData as? Set<*>).orEmpty()
        val lift = if (quietFirst) quietLift.roundToPx() else 0
        val tuck = if (quietFirst) gap else 0

        return layout(width, heights.sum() + gap * (lines.size - 1).coerceAtLeast(0) - lift - tuck) {
            var y = -lift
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
                y += heights[index] + if (index == 0) gap - tuck else gap
            }
        }
    }
}

/**
 * A button in a [TaskActions] row: its label's width on one line ([oneLine]), whether it's the main action, a glyph alone that
 * keeps its size, one that takes a line of its own on a phone ([taskOption]) or shares the main one's while they fit
 * ([besideMain]), or the way back that holds the start.
 */
internal data class BarSlot(
    val oneLine: Int,
    val main: Boolean = false,
    val glyph: Boolean = false,
    val ownLine: Boolean = false,
    val beside: Boolean = false,
    val start: Boolean = false,
    val ask: Boolean = false,
)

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
    val taken = slots.filterIndexed { index, slot -> slot.glyph || index == main }.sumOf { it.oneLine + gap }

    fun keepsSize(index: Int) = slots[index].glyph || (main >= 0 && slots[index].beside && taken + slots[index].oneLine <= width)

    val (row, above) = slots.indices.partition { keepsSize(it) || it == main }
    val lines = above.map { listOf(it to width) }
    if (row.isEmpty()) return lines
    val icons = row.filter { keepsSize(it) }.map { it to slots[it].oneLine }
    val free = width - icons.sumOf { it.second } - gap * (row.size - 1)
    if (main >= 0 && icons.size > 1 && free + gap >= 0 && free < slots[main].oneLine) {
        return lines + listOf(icons, listOf(main to width))
    }
    if (free <= 0) {
        return lines + row.map { index -> listOf(index to if (slots[index].glyph) slots[index].oneLine else width) }
    }
    return lines + listOf(row.map { index -> index to if (keepsSize(index)) slots[index].oneLine else free })
}

internal val LocalInTaskActions = compositionLocalOf { false }

/** An action that takes a full line in [TaskActions] even next to just one other labeled button. */
fun Modifier.taskOption(): Modifier = barItem(BarRole.OwnLine)

/** A second action of a word or two, which shares the main one's line in [TaskActions] while they fit. */
fun Modifier.besideMain(): Modifier = barItem(BarRole.Beside)

/** Main's `TASK_COLUMN_CLASS`: a task's one column, at a readable measure with the page’s margins. Its parent places it. */
@Composable
fun Modifier.taskColumn(): Modifier {
    val margin = pageMargin()
    return widthIn(max = TASK_COLUMN_WIDTH).fillMaxWidth().layoutPageMargin(margin).padding(horizontal = margin)
}

/** [taskColumn] in the middle of the whole width, for a page that holds nothing beside it. */
@Composable
fun Modifier.centeredTaskColumn(): Modifier = fillMaxWidth().wrapContentWidth(Alignment.CenterHorizontally).taskColumn()

/** [taskColumn] in a task's bottom bar, which keeps the column's sides itself: as wide as what the column holds. */
@Composable
fun Modifier.taskBarColumn(): Modifier = widthIn(max = TASK_COLUMN_WIDTH - pageMargin() * 2).fillMaxWidth()

internal val TASK_COLUMN_WIDTH = 640.dp
private val MAIN_ACTION_WIDTH = 160.dp

/** The bar and its note use the same breakpoint as the web frame, before the task column limits their width. */
@Composable
fun isWideBar(): Boolean {
    val width = LocalWindowInfo.current.containerSize.width
    return !isOnBookPage() && with(LocalDensity.current) { width.toDp() >= WIDE_BAR_WIDTH * fontScale.coerceAtLeast(1f) }
}

private val WIDE_BAR_WIDTH = 1024.dp

/**
 * The one other action beside a screen's main one (Skip, "Later, in Settings", "Play lesson 1"): quiet words, on their own
 * line above the main action on a phone and before it on a wide bar, so the main action is always last.
 */
@Composable
fun QuietAction(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
    focusableWhenDisabled: Boolean = false,
    leadingIcon: (@Composable () -> Unit)? = null,
    content: @Composable RowScope.() -> Unit,
) {
    TextButton(
        onClick = onClick,
        modifier = modifier.taskOption().barItem(BarRole.Quiet),
        enabled = enabled,
        busy = busy,
        focusableWhenDisabled = focusableWhenDisabled,
        leadingIcon = leadingIcon,
        colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.onSurfaceVariant),
        content = content,
    )
}
