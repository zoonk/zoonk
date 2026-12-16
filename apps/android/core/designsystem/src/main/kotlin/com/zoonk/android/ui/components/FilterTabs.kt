package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.zoonkType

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

    val group = Modifier.fillMaxWidth().selectableGroup().semantics { contentDescription = label }
    val chip: @Composable (FilterTab, Modifier) -> Unit = { tab, size ->
        FilterChip(
            modifier = size,
            shape = MaterialTheme.shapes.small,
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
            modifier.then(group).padding(horizontal = LIST_ITEM_INSET),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) { tabs.forEach { chip(it, Modifier) } }
    } else {
        BoxWithConstraints(modifier) {
            val edge = minOf(CHIP_FADE, maxWidth / 4)
            val size = Modifier.widthIn(max = maxWidth - edge * 2)
            // A pick made elsewhere, such as a category the page opened on, is in sight, not past the screen's edge.
            val selected = tabs.indexOfFirst { it.selected }
            val row = rememberLazyListState(initialFirstVisibleItemIndex = selected.coerceAtLeast(0))
            val fade = with(LocalDensity.current) { edge.roundToPx() }
            LaunchedEffect(selected, fade, maxWidth) {
                val info = row.layoutInfo
                val start = info.viewportStartOffset + if (row.canScrollBackward) fade else 0
                val end = info.viewportEndOffset - if (row.canScrollForward) fade else 0
                val inSight =
                    info.visibleItemsInfo.any {
                        it.index == selected && it.offset >= start && it.offset + it.size <= end
                    }
                if (selected >= 0 && !inSight) {
                    row.animateScrollToItem(selected, scrollOffset = info.beforeContentPadding - fade)
                }
            }
            LazyRow(
                modifier = group.fadeCutEdges(row, fade.toFloat()).layoutScrollSign(),
                state = row,
                verticalAlignment = Alignment.CenterVertically,
                contentPadding = PaddingValues(horizontal = LIST_ITEM_INSET),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(tabs.size, key = { tabs[it].key ?: "all" }) { index -> chip(tabs[index], size) }
            }
        }
    }
}

private val CHIP_FADE = 64.dp

private fun Modifier.fadeCutEdges(
    row: LazyListState,
    fade: Float,
): Modifier =
    horizontalFade {
        val start = if (row.canScrollBackward) fade else 0f
        val end = if (row.canScrollForward) fade else 0f
        start to end
    }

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
