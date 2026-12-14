package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.zoonkType
import kotlin.math.min

/** One of the groups a list narrows to: null [key] is every group. */
@Immutable
data class FilterTab(
    val key: String?,
    val label: String,
    val count: Long,
    val selected: Boolean,
    val leading: (@Composable () -> Unit)? = null,
)

/**
 * Main's row of tabs that scrolls sideways, for a list's groups where there's no room beside it:
 * the open group is checked. [counts] ends each chip with how many it lists.
 */
@Composable
fun FilterChips(
    tabs: List<FilterTab>,
    label: String,
    onSelect: (String?) -> Unit,
    modifier: Modifier = Modifier,
    counts: Boolean = false,
    wrap: Boolean = false,
) {
    val locale = currentLocale()

    val group = modifier.fillMaxWidth().selectableGroup().semantics { contentDescription = label }
    val chip: @Composable (FilterTab) -> Unit = { tab ->
        FilterChip(
            selected = tab.selected,
            onClick = { onSelect(tab.key) },
            label = { Text(tab.label, style = MaterialTheme.typography.labelMedium) },
            leadingIcon =
                if (tab.selected) {
                    {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            FilterCheck()
                            tab.leading?.invoke()
                        }
                    }
                } else {
                    tab.leading
                },
            trailingIcon =
                if (counts) {
                    {
                        val scheme = MaterialTheme.colorScheme
                        Text(
                            formatNumber(tab.count.toDouble(), locale),
                            color = if (tab.selected) scheme.onSurface else scheme.onSurfaceVariant,
                            style = MaterialTheme.zoonkType.data,
                        )
                    }
                } else {
                    null
                },
            colors =
                FilterChipDefaults.filterChipColors(
                    labelColor = MaterialTheme.colorScheme.onSurface,
                    iconColor = MaterialTheme.colorScheme.onSurface,
                    selectedContainerColor = Color.Transparent,
                    selectedLabelColor = MaterialTheme.colorScheme.onSurface,
                    selectedLeadingIconColor = MaterialTheme.colorScheme.onSurface,
                ),
            border =
                FilterChipDefaults.filterChipBorder(
                    enabled = true,
                    selected = tab.selected,
                    borderColor = MaterialTheme.colorScheme.outline,
                    selectedBorderColor = MaterialTheme.colorScheme.outline,
                    selectedBorderWidth = 1.dp,
                ),
        )
    }
    if (wrap) {
        FlowRow(
            group.padding(horizontal = LIST_ITEM_INSET),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) { tabs.forEach { chip(it) } }
    } else {
        // A pick made elsewhere, such as a category the page opened on, is in sight, not past the screen's edge.
        val selected = tabs.indexOfFirst { it.selected }
        val row = rememberLazyListState(initialFirstVisibleItemIndex = selected.coerceAtLeast(0))
        LaunchedEffect(selected) {
            val info = row.layoutInfo
            val inSight =
                info.visibleItemsInfo.any {
                    it.index == selected && it.offset >= info.viewportStartOffset && it.offset + it.size <= info.viewportEndOffset
                }
            if (selected >= 0 && !inSight) {
                row.animateScrollToItem(selected)
            }
        }
        LazyRow(
            modifier = group.fadeCutEdges(row).layoutScrollSign(),
            state = row,
            contentPadding = PaddingValues(horizontal = LIST_ITEM_INSET),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(tabs.size, key = { tabs[it].key ?: "all" }) { index -> chip(tabs[index]) }
        }
    }
}

/** Main's `HorizontalScroll`: a chip cut by the row's edge fades out, so the row reads as one that scrolls. */
private fun Modifier.fadeCutEdges(row: LazyListState): Modifier =
    graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)
        .drawWithContent {
            drawContent()
            val width = size.width
            val fade = min(CHIP_FADE.toPx(), width / 4)
            val start = if (row.canScrollBackward) fade else 0f
            val end = if (row.canScrollForward) fade else 0f
            if (width <= 0f || (start == 0f && end == 0f)) return@drawWithContent
            val (left, right) = if (layoutDirection == LayoutDirection.Rtl) end to start else start to end
            val stops =
                buildList {
                    if (left > 0f) add(0f to Color.Transparent)
                    add(left / width to Color.Black)
                    add((width - right) / width to Color.Black)
                    if (right > 0f) add(1f to Color.Transparent)
                }
            drawRect(Brush.horizontalGradient(*stops.toTypedArray()), blendMode = BlendMode.DstIn)
        }

private val CHIP_FADE = 64.dp

/** Main's column of the same tabs, where there's room beside the list: the group shown on `muted`, each with its count. */
@Composable
fun FilterList(
    tabs: List<FilterTab>,
    label: String,
    onSelect: (String?) -> Unit,
    modifier: Modifier = Modifier,
) {
    val locale = currentLocale()

    Column(modifier.selectableGroup().semantics { contentDescription = label }) {
        tabs.forEach { tab ->
            ListRow(
                headline = { Text(tab.label) },
                modifier =
                    Modifier
                        .selectable(selected = tab.selected, role = Role.Tab) { onSelect(tab.key) }
                        .then(if (tab.selected) Modifier.revealWhenShown(key = tabs.size) else Modifier),
                highlighted = tab.selected,
                leading = tab.leading,
                meta = {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        if (tab.selected) FilterCheck()
                        Text(formatNumber(tab.count.toDouble(), locale))
                    }
                },
            )
        }
    }
}

@Composable
private fun FilterCheck() {
    Icon(painterResource(R.drawable.ic_check), contentDescription = null, modifier = Modifier.size(16.dp))
}
