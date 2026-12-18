package com.zoonk.android.ui.scaffold

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Scaffold
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.WithStatusAction
import com.zoonk.android.ui.components.layoutPageMargin

/**
 * The parts of a tab root's app bar that come from features above the tabs (the goal switcher,
 * level and account menu), which the shell provides through [LocalTabRootBar].
 */
class TabRootBar(
    val title: @Composable () -> Unit,
    val actions: @Composable RowScope.() -> Unit,
)

val LocalTabRootBar = staticCompositionLocalOf<TabRootBar?> { null }

/**
 * A tab's own page (Today, the Plan, the buddy): main's app bar as its top app bar, with the goal
 * switcher, the belt and level that lead to Statistics and the account menu. Search is the bottom
 * bar's or the rail's last item, or heads the drawer. Pages a tab opens have their own top app bar
 * with the way back instead. On an unfolded book foldable the goal ends on the page before the
 * fold, as the page's first pane does.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TabRootScaffold(
    modifier: Modifier = Modifier,
    content: @Composable (PaddingValues) -> Unit,
) {
    val bar = LocalTabRootBar.current

    BoxWithConstraints(modifier.layoutPageMargin(pageMargin())) {
        // The title starts 16dp into the bar and ends as far before the fold.
        val title = pageFold(maxWidth)?.let { Modifier.widthIn(max = it.start - 32.dp) } ?: Modifier

        WithStatusAction(enabled = true) { retry ->
            Scaffold(
                topBar = {
                    if (bar != null) {
                        TopAppBar(
                            title = { Box(title) { bar.title() } },
                            modifier = Modifier.padding(horizontal = pageListMargin()),
                            actions = { PageBarActions(bar.actions) },
                        )
                    }
                },
                bottomBar = { if (retry != null) BottomBar { retry() } },
                content = content,
            )
        }
    }
}
