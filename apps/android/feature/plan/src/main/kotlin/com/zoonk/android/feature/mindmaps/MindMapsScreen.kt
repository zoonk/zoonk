package com.zoonk.android.feature.mindmaps

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.goalcontent.WithPlanGoal
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.CountTab
import com.zoonk.android.ui.components.CountTabs
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.OpeningDay
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.rememberOpeningDay
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.BottomBar
import com.zoonk.android.ui.scaffold.DETAIL_PAGE_WIDTH
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.PageWithSupportingPane
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.GoalMindMap
import com.zoonk.api.models.GoalMindMaps
import com.zoonk.api.models.MindMapAllowanceStop
import com.zoonk.api.models.SavedMindMap
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds
import kotlin.time.toJavaInstant

@Composable
fun MindMapsScreen(
    route: AppRoute.MindMaps,
    app: AppContainer,
    navigator: AppNavigator,
) {
    WithPlanGoal(app.learnerSummary.summary, navigator) { goal ->
        val host = mindMapsHost(app)
        if (host == null) {
            PageScaffold(onBack = { navigator.back() }) {
                NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Today) }, Modifier.padding(it))
            }
        } else {
            MindMapsContent(goal.id, host, navigator, subject = route.subject)
        }
    }
}

@Composable
internal fun MindMapsContent(
    goalId: UUID,
    host: MindMapsHost,
    navigator: AppNavigator,
    subject: String? = null,
) {
    val resource = host.store.list[goalId]
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    val back: () -> Unit = { navigator.back() }
    val maps = host.maps(goalId)
    host.SavesSaid(maps)

    when (val shown = state) {
        is LoadState.Loaded -> {
            val requests by maps.requests.collectAsStateWithLifecycle()
            val saves by maps.saves.collectAsStateWithLifecycle()
            val createAll by maps.createAll.collectAsStateWithLifecycle()

            FollowListWhileOnItsWay(resource, shown.value.chapters, requests)
            RereadWhenOfferOpens(resource, shown.value.createOffer.stop)

            CompositionLocalProvider(LocalPrivatePictures provides host.pictures) {
                MindMapsPage(
                    mindMaps = shown.value,
                    state =
                        MindMapsState(
                            requests,
                            saves,
                            createAll,
                            host.plus(),
                            host.tier(),
                            host.mapCaps(),
                            savedShown = maps.savedShown(shown.value.saved, saves),
                        ),
                    actions =
                        MindMapsActions(
                            back = back,
                            create = maps::create,
                            createAll = maps::createAll,
                            save = maps::save,
                            navigate = navigator::open,
                            study = { tab, place -> navigator.open(AppRoute.MindMapStudy(goalId.toString(), tab.key, place?.start)) },
                        ),
                    subject = subject,
                )
            }
        }

        is LoadState.Failed -> {
            PageScaffold(onBack = back) { padding ->
                if (shown.error == ApiError.NotFound) {
                    NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Today) }, Modifier.padding(padding))
                } else {
                    LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } }, modifier = Modifier.padding(padding))
                }
            }
        }

        LoadState.Empty -> {
            PageScaffold(onBack = back) { NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Today) }, Modifier.padding(it)) }
        }

        LoadState.Idle, LoadState.Loading -> {
            PageScaffold(onBack = back) { PageLoading(Modifier.padding(it), MaterialTheme.colorScheme.tertiary) }
        }
    }
}

/**
 * One follower for the whole page while maps are on their way: the list again every 5 seconds while
 * one is drawn, every 15 while only lessons are written, only while the screen is started.
 */
@Composable
private fun FollowListWhileOnItsWay(
    resource: Resource<GoalMindMaps>,
    chapters: List<GoalMindMap>,
    requests: Map<UUID, MindMapLocal>,
) {
    val every = listCadence(chapters, requests.values.any { it.pending }) ?: return
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(resource, lifecycle, every) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                delay(every)
                resource.refresh()
            }
        }
    }
}

/**
 * The day the offer's stop gave comes while the page shows: the page reads its offer once, so its counts and Create
 * all are today's. Only a day still to come when the page saw it arms that read; one already past asks for nothing.
 */
@Composable
private fun RereadWhenOfferOpens(
    resource: Resource<GoalMindMaps>,
    stop: MindMapAllowanceStop?,
) {
    val clock = LocalClock.current
    val at = stop?.availableAt?.toJavaInstant()
    val ahead = remember(resource, at) { at?.isAfter(clock.instant()) == true }
    if (!ahead || rememberOpeningDay(at) != OpeningDay.Open) return
    LaunchedEffect(resource, at) { resource.refresh() }
}

/** How often the list asks again: drawing takes half a minute, writing lessons minutes; null when nothing is on its way. */
internal fun listCadence(
    chapters: List<GoalMindMap>,
    pending: Boolean,
): Duration? =
    when {
        pending || chapters.any { it.status == GoalMindMap.Status.DRAWING } -> 5.seconds
        chapters.any { it.status == GoalMindMap.Status.WRITING_LESSONS } -> 15.seconds
        else -> null
    }

/** What the page shows besides the list: taps on their way and the learner's plan. */
internal data class MindMapsState(
    val requests: Map<UUID, MindMapLocal> = emptyMap(),
    val saves: Map<MindMapTarget, Boolean> = emptyMap(),
    val createAll: CreateAll? = null,
    val plus: Boolean = false,
    val tier: LimitTier = LimitTier.Free,
    val mapCaps: MapCaps? = null,
    /** The Saved tab's maps, each one changed on this visit kept where it showed; null lists them as read. */
    val savedShown: List<SavedMindMap>? = null,
)

internal data class MindMapsActions(
    val back: () -> Unit,
    val create: (UUID) -> Unit,
    val navigate: (AppRoute) -> Unit,
    val createAll: () -> Unit = {},
    val save: (target: MindMapTarget, saved: Boolean) -> Unit = { _, _ -> },
    val study: (tab: StudyTab, place: MapPlace?) -> Unit = { _, _ -> },
)

/**
 * Main's Mind maps page: the goal, Study, and three tabs (chapters' maps, lessons' maps and the saved
 * ones), each a bounded index of the maps that exist; the chapters whose maps aren't made yet end the
 * Chapters tab. It opens at the tab the server picks, and the first time at [subject]'s maps there,
 * unfolded, as main's `?subject=` does.
 */
@Composable
internal fun MindMapsPage(
    mindMaps: GoalMindMaps,
    state: MindMapsState,
    actions: MindMapsActions,
    subject: String? = null,
    initialTab: StudyTab? = null,
    notMadeShown: Boolean = false,
) {
    var picked by rememberSaveable { mutableStateOf(initialTab?.key) }
    val tab = StudyTab.of(picked) ?: mindMaps.firstTab.tab
    var opened by rememberSaveable { mutableStateOf(listOfNotNull(subject)) }
    var showAll by rememberSaveable { mutableStateOf(emptyList<String>()) }
    // Only on arrival: a learner who closes it keeps it closed.
    var notMadeOpen by rememberSaveable { mutableStateOf(notMadeShown) }
    val listState = rememberLazyListState(initialFirstVisibleItemIndex = mindMaps.subjectItem(tab, subject) ?: 0)
    val title = stringResource(R.string.navigation_mind_maps)

    val tabActions =
        TabActions(
            page = actions,
            state = state,
            toggleSubject = { key -> opened = if (key in opened) opened - key else opened + key },
            showAll = { showAll = showAll + tab.key },
            toggleNotMade = { notMadeOpen = !notMadeOpen },
        )

    val study = { actions.study(tab, null) }.takeIf { mindMaps.listedSaves(state.saves).deck(tab).isNotEmpty() }
    val studyBar: (@Composable ColumnScope.() -> Unit)? =
        study?.let { { TaskActions { main -> Button(onClick = it, modifier = main) { Text(stringResource(R.string.mindmaps_study)) } } } }
    // With No map yet beside them, the maps' column is no longer the page's middle: the page's bars keep to its edges,
    // and Study maps goes under the maps, ending where their column does, as main's.
    var notMadeBeside by remember { mutableStateOf(false) }

    PageScaffold(
        onBack = actions.back,
        title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        columnWidth = if (notMadeBeside) Dp.Unspecified else DETAIL_PAGE_WIDTH,
        bottomBar = studyBar.takeUnless { notMadeBeside },
    ) { padding ->
        val shown = IndexState(opened.toSet(), tab.key in showAll)

        // Main's right column: beside the maps on every tab where there's room, so the page keeps its width as tabs
        // switch; without it, the list follows the chapters' maps.
        PageWithSupportingPane(
            modifier = Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding),
            panesTouch = true,
            supportingPane =
                mindMaps.notMade.takeIf { it.isNotEmpty() }?.let {
                    {
                        Row {
                            VerticalDivider()
                            LazyColumn(Modifier.fillMaxSize(), contentPadding = pagePadding()) {
                                notMadeBlock(mindMaps, shown, notMadeOpen, tabActions, beside = true)
                            }
                        }
                    }
                },
        ) { beside ->
            SideEffect { notMadeBeside = beside }
            Column(Modifier.fillMaxSize()) {
                BeforeFold(Modifier.weight(1f)) { beforeFold ->
                    LazyColumn(beforeFold.centeredColumn(DETAIL_PAGE_WIDTH), listState, pagePadding()) {
                        item(key = "hero", contentType = "hero") {
                            PageTitleRow(title, Modifier.padding(bottom = 16.dp))
                        }
                        stickyHeader(key = "tabs", contentType = "tabs") {
                            MindMapsTabs(tab, mindMaps.tabCounts(state.saves)) { picked = it.key }
                        }

                        when (tab) {
                            StudyTab.Chapters -> chaptersTab(mindMaps, shown, notMadeOpen, tabActions, listsNotMade = !beside)
                            StudyTab.Lessons -> lessonsTab(mindMaps, shown, tabActions)
                            StudyTab.Saved -> savedTab(mindMaps, shown, tabActions)
                        }
                    }
                }
                if (beside) studyBar?.let { BottomBar(columnWidth = DETAIL_PAGE_WIDTH, content = it) }
            }
        }
    }
}

/** The hero and the tabs come before a tab's index. */
private const val ITEMS_BEFORE_INDEX = 2

/** Where [subject]'s title sits in [tab]'s list as the page opens, with its maps unfolded; null when the tab doesn't list it. */
internal fun GoalMindMaps.subjectItem(
    tab: StudyTab,
    subject: String?,
): Int? {
    val opened = setOfNotNull(subject)
    val entries =
        when (tab) {
            StudyTab.Chapters -> boundedIndex(chapterIndex(), opened, showAll = false)
            StudyTab.Lessons -> boundedIndex(lessonIndex(), opened, showAll = false)
            StudyTab.Saved -> return null
        }
    val at = entries.indexOfFirst { it is IndexEntry.Subject && it.key == subject }
    return if (at < 0) null else ITEMS_BEFORE_INDEX + at
}

internal data class IndexState(
    val opened: Set<String>,
    val showAll: Boolean,
)

internal class TabActions(
    val page: MindMapsActions,
    val state: MindMapsState,
    val toggleSubject: (String) -> Unit,
    val showAll: () -> Unit,
    val toggleNotMade: () -> Unit,
) {
    fun saved(
        target: MindMapTarget,
        server: Boolean,
    ) = state.saves[target] ?: server
}

/** Material's tabs, each with how many maps it lists. */
@Composable
private fun MindMapsTabs(
    tab: StudyTab,
    counts: Map<StudyTab, Int>,
    onPick: (StudyTab) -> Unit,
) {
    CountTabs(
        tabs =
            StudyTab.entries.map { each ->
                val label = stringResource(each.label)
                val count = counts.getValue(each)
                val number = formatNumber(count.toDouble(), currentLocale())
                CountTab(label, count, spoken = pluralStringResource(R.plurals.mindmaps_tab_spoken, count, label, number))
            },
        selected = tab.ordinal,
        onPick = { onPick(StudyTab.entries[it]) },
    )
}

private val StudyTab.label: Int
    get() =
        when (this) {
            StudyTab.Chapters -> R.string.mindmaps_tab_chapters
            StudyTab.Lessons -> R.string.mindmaps_tab_lessons
            StudyTab.Saved -> R.string.mindmaps_tab_saved
        }

/** A tab's index: subjects' titles (folding once it's long), its rows, and Show all. */
internal fun <T> LazyListScope.index(
    tab: StudyTab,
    entries: List<IndexEntry<T>>,
    actions: TabActions,
    rowKey: (T) -> String,
    row: @Composable (T, divided: Boolean) -> Unit,
) {
    itemsIndexed(
        entries,
        key = { _, entry ->
            when (entry) {
                is IndexEntry.Subject -> "${tab.key}-subject-${entry.key}"
                is IndexEntry.Row -> "${tab.key}-${rowKey(entry.row)}"
                is IndexEntry.ShowAll -> "${tab.key}-all"
            }
        },
        contentType = { _, entry -> entry::class.simpleName },
    ) { index, entry ->
        when (entry) {
            is IndexEntry.Subject -> SubjectTitle(entry, actions.toggleSubject)
            is IndexEntry.Row -> row(entry.row, index > 0 && entries[index - 1] is IndexEntry.Row)
            is IndexEntry.ShowAll -> ShowAll(entry.count, actions.showAll)
        }
    }
}

@Composable
internal fun SubjectTitle(
    subject: IndexEntry.Subject,
    toggle: (String) -> Unit,
) {
    val count = pluralStringResource(R.plurals.mindmaps_chapter_count, subject.count, subject.count)
    val open = subject.open
    if (open == null) {
        SectionHeader(subject.name, Modifier.padding(top = 24.dp, bottom = 8.dp), detail = count)
    } else {
        ListRow(
            headline = { Text(subject.name, style = MaterialTheme.zoonkType.sectionTitle) },
            modifier = Modifier.bleed(LIST_ITEM_INSET).padding(top = 8.dp),
            onClick = { toggle(subject.key) },
            expanded = open,
            meta = { Text(count) },
        )
    }
}

@Composable
private fun ShowAll(
    count: Int,
    onClick: () -> Unit,
) {
    ListRow(
        headline = { Text(stringResource(R.string.mindmaps_show_all, formatNumber(count.toDouble(), currentLocale()))) },
        modifier = Modifier.bleed(LIST_ITEM_INSET).padding(top = 4.dp),
        onClick = onClick,
        expanded = false,
    )
}

/** A row's hairline above it, under the row before it. */
@Composable
internal fun Divided(
    divided: Boolean,
    content: @Composable () -> Unit,
) {
    Column(Modifier.bleed(LIST_ITEM_INSET).background(MaterialTheme.colorScheme.surface)) {
        if (divided) ListDivider()
        content()
    }
}

/** Main's `EmptyTab`: one muted line where a tab has nothing to show. */
@Composable
internal fun TabEmpty(text: Int) {
    Text(
        stringResource(text),
        Modifier.padding(top = 16.dp),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}
