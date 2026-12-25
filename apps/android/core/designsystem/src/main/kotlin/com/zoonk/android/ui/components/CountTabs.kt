package com.zoonk.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PrimaryScrollableTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRowDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.zoonkType

@Immutable
data class CountTab(
    val label: String,
    val count: Int? = null,
    val spoken: String? = null,
    val mark: (@Composable () -> Unit)? = null,
)

/** A label is never cut or broken: a row too narrow for its tabs scrolls, as main's do. */
@Composable
fun CountTabs(
    tabs: List<CountTab>,
    selected: Int,
    onPick: (Int) -> Unit,
    modifier: Modifier = Modifier,
    apart: Boolean = false,
) {
    val locale = currentLocale()
    val numbers = tabs.map { tab -> tab.count?.let { formatNumber(it.toDouble(), locale) }.orEmpty() }
    val labelStyle = MaterialTheme.typography.titleSmall
    val countStyle = MaterialTheme.zoonkType.data
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val markSize = rowMarkSize()

    BoxWithConstraints(modifier.bleed(LIST_ITEM_INSET).fillMaxWidth()) {
        val natural =
            with(density) {
                tabs.indices
                    .sumOf { index ->
                        val label =
                            if (tabs[index].mark != null) {
                                markSize.roundToPx()
                            } else {
                                measurer.measure(tabs[index].label, labelStyle, softWrap = false).size.width
                            }
                        label + measurer.measure(numbers[index], countStyle, softWrap = false).size.width
                    }.toDp()
            } + (COUNT_GAP + TAB_PADDING * 2) * tabs.size
        val fits = natural <= maxWidth

        val tab: @Composable (Int) -> Unit = { index ->
            val each = tabs[index]
            Tab(
                selected = index == selected,
                onClick = { onPick(index) },
                modifier = Modifier.heightIn(min = TAB_HEIGHT),
                selectedContentColor = MaterialTheme.colorScheme.onSurface,
                unselectedContentColor = MaterialTheme.colorScheme.onSurfaceVariant,
            ) {
                val words =
                    if (each.spoken != null) Modifier.clearAndSetSemantics { contentDescription = each.spoken } else Modifier
                Row(
                    words.padding(horizontal = TAB_PADDING),
                    horizontalArrangement = Arrangement.spacedBy(COUNT_GAP),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    val mark = each.mark
                    if (mark != null) {
                        Box(Modifier.semantics { contentDescription = each.label }) { mark() }
                    } else {
                        Text(each.label, style = labelStyle, softWrap = false)
                    }
                    if (numbers[index].isNotEmpty()) {
                        Text(
                            numbers[index],
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = countStyle,
                            softWrap = false,
                        )
                    }
                }
            }
        }

        if (fits && !apart) {
            PrimaryScrollableTabRow(
                selectedTabIndex = selected,
                containerColor = MaterialTheme.colorScheme.surface,
                edgePadding = 0.dp,
                minTabWidth = 0.dp,
            ) { tabs.indices.forEach { tab(it) } }
        } else {
            DrawnTabs(tabs.size, selected, apartAt = tabs.lastIndex.takeIf { fits }, scrolls = !fits, tab)
        }
    }
}

/**
 * Tabs Material's row can't lay out: one wider than the row scrolls with the kit's fade at the edge that has more and
 * brings the picked tab into view, as Material's scrollable row does; one that fits can set the tab at [apartAt] at its end.
 */
@Composable
private fun DrawnTabs(
    count: Int,
    selected: Int,
    apartAt: Int?,
    scrolls: Boolean,
    tab: @Composable (Int) -> Unit,
) {
    val scroll = rememberScrollState()
    val starts = remember { mutableStateMapOf<Int, Int>() }
    LaunchedEffect(selected, starts[selected]) { starts[selected]?.let { scroll.animateScrollTo(it) } }
    Column(Modifier.background(MaterialTheme.colorScheme.surface)) {
        Row(Modifier.fillMaxWidth().then(if (scrolls) Modifier.fadingHorizontalScroll(scroll) else Modifier)) {
            repeat(count) { index ->
                if (index == apartAt) Spacer(Modifier.weight(1f))
                Column(Modifier.width(IntrinsicSize.Max).onPlaced { starts[index] = it.positionInParent().x.toInt() }) {
                    tab(index)
                    if (index == selected) {
                        TabRowDefaults.PrimaryIndicator(Modifier.fillMaxWidth().padding(horizontal = TAB_PADDING), width = Dp.Unspecified)
                    }
                }
            }
        }
        HorizontalDivider()
    }
}

/** Material's tab sides. */
private val TAB_PADDING = 16.dp
private val COUNT_GAP = 6.dp
private val TAB_HEIGHT = 48.dp
