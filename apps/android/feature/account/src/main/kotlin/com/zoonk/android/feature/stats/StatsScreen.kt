package com.zoonk.android.feature.stats

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.adaptive.ExperimentalMaterial3AdaptiveApi
import androidx.compose.material3.adaptive.layout.AnimatedPane
import androidx.compose.material3.adaptive.layout.ListDetailPaneScaffold
import androidx.compose.material3.adaptive.layout.PaneAdaptedValue
import androidx.compose.material3.adaptive.layout.ThreePaneScaffoldValue
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.hasContent
import com.zoonk.android.data.value
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ChartInspector
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.holdsChartTooltips
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.pageDirective
import com.zoonk.android.ui.scaffold.pageListMargin
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.api.models.CurrentUserActivityResponseActivity
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

/** Main's stats section: its pages, in its nav's order. */
enum class StatsPage(
    val route: AppRoute,
    @param:StringRes val label: Int,
) {
    Overview(AppRoute.Statistics, R.string.stats_overview),
    Level(AppRoute.StatsLevel, R.string.stats_level),
    Energy(AppRoute.StatsEnergy, R.string.stats_energy),
    Activity(AppRoute.StatsActivity, R.string.stats_activity),
    Score(AppRoute.StatsScore, R.string.stats_score),
    Patterns(AppRoute.StatsPatterns, R.string.stats_patterns),
}

/** What a stats page needs from the frame: its own pane's room (medium and up, and that with the list beside it) and a way to its sibling pages. */
internal class StatsContext(
    val app: AppContainer,
    val navigator: AppNavigator,
    val stats: StatsStore,
    val wide: Boolean,
    val expanded: Boolean,
    val inspector: ChartInspector,
) {
    fun open(page: StatsPage) = navigator.open(page.route)
}

/**
 * Main's stats layout: the page's name in the bar and over its content, with the line that says how its number moves. On phones the
 * overview's tiles lead to each page, as on main; where the page splits into panes (expanded widths,
 * an unfolded book foldable) the section's list sits beside the page, and the page lays out by the
 * room its own pane has. Pull to refresh reads every read the page shows again.
 */
@OptIn(ExperimentalMaterial3AdaptiveApi::class)
@Composable
fun StatsScreen(
    page: StatsPage,
    app: AppContainer,
    navigator: AppNavigator,
    stats: StatsStore = app.stats,
) {
    val inspector = remember { ChartInspector() }

    val empty = statsEmpty(page, stats)

    PageScaffold(
        onBack = { navigator.back() },
        title = { Text(stringResource(page.title)) },
        bottomBar =
            empty?.let { label ->
                {
                    TaskActionBar {
                        TaskActions { main ->
                            Button(onClick = { navigator.showRoot(AppTab.Today) }, modifier = main) { Text(stringResource(label)) }
                        }
                    }
                }
            },
    ) { padding ->
        BoxWithConstraints(Modifier.fillMaxSize().padding(padding).holdsChartTooltips(inspector)) {
            val directive = pageDirective(maxWidth, panesTouch = true)
            val listBeside = directive.maxHorizontalPartitions > 1

            ListDetailPaneScaffold(
                directive = directive,
                value =
                    ThreePaneScaffoldValue(
                        primary = PaneAdaptedValue.Expanded,
                        secondary = if (listBeside) PaneAdaptedValue.Expanded else PaneAdaptedValue.Hidden,
                        tertiary = PaneAdaptedValue.Hidden,
                    ),
                listPane = { AnimatedPane(Modifier.preferredWidth(NAV_WIDTH)) { StatsNavList(page, navigator) } },
                detailPane = {
                    AnimatedPane {
                        BoxWithConstraints {
                            val wide = maxWidth >= WindowSizeClass.WIDTH_DP_MEDIUM_LOWER_BOUND.dp
                            StatsPageArea(page, StatsContext(app, navigator, stats, wide, expanded = listBeside && wide, inspector))
                        }
                    }
                },
            )
        }
    }
}

@Composable
private fun StatsPageArea(
    page: StatsPage,
    context: StatsContext,
) {
    val shown = shownBy(page, context.stats, context.wide)
    val state by shown.first().collectShown()
    val isRefreshing by remember(shown) { combine(shown.map { it.isRefreshing }) { reads -> reads.any { it } } }
        .collectAsStateWithLifecycle(false)
    val scope = rememberCoroutineScope()
    val refresh: () -> Unit = { shown.forEach { scope.launch { it.refresh() } } }

    PullToRefreshBox(isRefreshing = isRefreshing, onRefresh = refresh, modifier = Modifier.fillMaxSize()) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier.widthIn(max = PAGE_WIDTH).fillMaxSize(),
                contentPadding = pagePadding(),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                item(key = "title") { PageTitleRow(stringResource(page.title)) }
                item(key = "content") {
                    when (state) {
                        LoadState.Idle, LoadState.Loading -> {
                            Box(
                                Modifier.fillMaxWidth().padding(48.dp),
                                contentAlignment = Alignment.Center,
                            ) { CircularProgressIndicator() }
                        }

                        is LoadState.Failed -> {
                            LoadFailedMessage(onRetry = refresh)
                        }

                        else -> {
                            StatsPageContent(page, context)
                        }
                    }
                }
            }
        }
    }
}

/** The overview's score trend shows only on wide windows. */
private fun shownBy(
    page: StatsPage,
    stats: StatsStore,
    wide: Boolean,
): List<Resource<*>> =
    when (page) {
        StatsPage.Overview -> listOfNotNull(stats.progress, stats.activity, stats.score.takeIf { wide }, stats.patterns)
        StatsPage.Level -> listOf(stats.progress)
        StatsPage.Energy -> listOf(stats.energy)
        StatsPage.Activity -> listOf(stats.activity)
        StatsPage.Score -> listOf(stats.score)
        StatsPage.Patterns -> listOf(stats.patterns)
    }

@Composable
private fun StatsPageContent(
    page: StatsPage,
    context: StatsContext,
) {
    when (page) {
        StatsPage.Overview -> StatsOverview(context)
        StatsPage.Level -> LevelPage(context)
        StatsPage.Energy -> EnergyPage(context)
        StatsPage.Activity -> ActivityPage(context)
        StatsPage.Score -> ScorePage(context)
        StatsPage.Patterns -> PatternsPage(context)
    }
}

/** Picking a page swaps the one shown, so back leaves the section instead of walking every page picked. */
@Composable
private fun StatsNavList(
    page: StatsPage,
    navigator: AppNavigator,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier
            .verticalScroll(rememberScrollState())
            .padding(horizontal = pageListMargin(), vertical = 12.dp)
            .selectableGroup()
            .semantics { isTraversalGroup = true },
    ) {
        StatsPage.entries.forEach { entry ->
            val selected = entry == page
            ListRow(
                headline = { Text(stringResource(entry.label)) },
                modifier = Modifier.semantics { this.selected = selected },
                onClick = {
                    if (!selected) {
                        if (page != StatsPage.Overview) navigator.back()
                        navigator.open(entry.route)
                    }
                },
                highlighted = selected,
                chevron = false,
            )
        }
    }
}

/** A learner who hasn't studied yet: main's empty state, whose bar leads to Today. */
@Composable
internal fun StatsEmpty() {
    Column(Modifier.padding(vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Icon(painterResource(R.drawable.ic_bar_chart), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                stringResource(R.string.stats_empty_title),
                modifier = Modifier.semantics { heading() },
                style = MaterialTheme.typography.titleMedium,
            )
            StatsLine(stringResource(R.string.stats_empty_line))
        }
    }
}

/**
 * The bar's way to Today when [page] has nothing to show yet: the overview still draws its empty
 * readouts and asks for a first lesson; a page with no read of its own says so and offers Today.
 */
@Composable
private fun statsEmpty(
    page: StatsPage,
    stats: StatsStore,
): Int? {
    val progress by stats.progress.collectShown()
    val shown =
        when (page) {
            StatsPage.Overview, StatsPage.Level -> progress
            StatsPage.Energy -> stats.energy.collectShown().value
            StatsPage.Activity -> stats.activity.collectShown().value
            StatsPage.Score -> stats.score.collectShown().value
            StatsPage.Patterns -> stats.patterns.collectShown().value
        }
    if (!shown.hasContent) return null
    val value = shown.value

    val empty =
        when (page) {
            StatsPage.Overview -> !progress.value.studied()
            StatsPage.Level -> progress.value?.level == null
            StatsPage.Activity -> ((value as? CurrentUserActivityResponseActivity)?.learningDays ?: 0L) == 0L
            else -> value == null
        }
    return when {
        !empty -> null
        page == StatsPage.Overview -> R.string.stats_start_lesson
        else -> R.string.stats_go_to_today
    }
}

/** One quiet sentence on a statistics page, such as what its empty state means. */
@Composable
internal fun StatsLine(text: String) {
    Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
}

/** The overview is the section itself, so the bar names it "Statistics". */
private val StatsPage.title: Int
    get() = if (this == StatsPage.Overview) R.string.navigation_statistics else label

private val PAGE_WIDTH = 960.dp
private val NAV_WIDTH = 264.dp
