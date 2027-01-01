package com.zoonk.android.feature.search

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.material3.ExpandedDockedSearchBar
import androidx.compose.material3.ExpandedFullScreenSearchBar
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SearchBar
import androidx.compose.material3.SearchBarDefaults
import androidx.compose.material3.SearchBarValue
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.HoldsWork
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.SignOutResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.catalog.CatalogQuery
import com.zoonk.android.feature.exam.ExamStore
import com.zoonk.android.feature.feedback.rememberSendFeedback
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.session.StopRef
import com.zoonk.android.feature.session.StopStart
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.look
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.components.shortcutListKey
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.HoldUntilFoldsRead
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.ExamMockSummary
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.launch
import java.util.UUID

/**
 * Main's "Search or ask…" box at the top of its sidebar: on a window wide enough for the drawer, a
 * Material `SearchBar` heads it, and the one search ([SearchHost]) opens docked under it.
 */
@Composable
fun DrawerSearchBar(modifier: Modifier = Modifier) {
    val search = LocalAppSearch.current ?: return

    DisposableEffect(search) {
        search.anchored = true
        onDispose { search.anchored = false }
    }

    SearchBar(
        state = search.state,
        inputField = { SearchField(search, onSearch = {}) },
        shape = RoundedCornerShape(ZoonkRadius.xl),
        modifier = modifier.fillMaxWidth(),
    )
}

/**
 * Search itself: what it finds and what a result does. It opens docked under the drawer's field
 * while the drawer shows it, and full screen elsewhere, so a window that changes size mid-search
 * keeps the same search. What the app already has filters as the learner types; only the catalog
 * is searched on the server.
 */
@Composable
internal fun SearchPanel(
    app: AppContainer,
    navigator: AppNavigator,
    search: AppSearch,
) {
    val state = search.state
    val text = search.text
    val switching = viewModel(key = "search-goal-switch") { SearchGoalSwitch(app.scope, app::switchGoal) }
    val stops = viewModel { SearchViewModel(app.goalStops) }
    val expanded = state.currentValue == SearchBarValue.Expanded
    val sendFeedback = rememberSendFeedback(app, "command-palette")

    // Back, a tap outside a docked panel and an opened result all end a search the same way.
    HoldsWork(expanded)
    LaunchedEffect(expanded) { if (!expanded) text.clearText() }

    val act: (SearchAction) -> Unit = { action ->
        search.close()
        when (action) {
            is SearchAction.Open -> {
                navigator.open(action.route)
            }

            is SearchAction.ShowTab -> {
                navigator.showRoot(action.tab)
            }

            is SearchAction.SwitchGoal -> {
                switching.switchTo(action.goalId)
            }

            SearchAction.SignOut -> {
                // The app's scope: closing search mustn't cancel it halfway.
                app.scope.launch {
                    if (app.sessions.signOut() is SignOutResult.Failed) {
                        app.snackbars.show(
                            R.string.account_sign_out_failed,
                        )
                    }
                }
            }

            SearchAction.SendFeedback -> {
                sendFeedback.open()
            }

            is SearchAction.Continue -> {
                stops.continueStop(action.stop)
            }
        }
    }

    // Search asks for the page under it, so leaving that page (another tab, back, a page opened) ends what it asked.
    key(navigator.currentRoute) {
        VisitOf(switching.visit)
        VisitOf(stops.visit)
    }
    ActOn(switching.failed) { app.snackbars.show(R.string.goal_switcher_failed) }
    ActOn(stops.continued) { continued ->
        when (continued) {
            is Continued.Open -> if (continued.route == null) navigator.showRoot(AppTab.Learn) else navigator.open(continued.route)
            Continued.Failed -> app.snackbars.show(R.string.search_continue_failed)
        }
    }

    val groups = if (expanded) rememberSearchGroups(app, text) else emptyList()
    val first =
        groups
            .firstOrNull()
            ?.items
            ?.firstOrNull()
            ?.takeIf { text.text.isNotBlank() }
    val enterOpens by rememberUpdatedState(first)

    val inputField = @Composable { SearchField(search, onSearch = { enterOpens?.let { act(it.action) } }) }

    val results =
        @Composable { shown: List<SearchGroup>, modifier: Modifier ->
            SearchResults(shown, words = text.text.toString().trim(), highlighted = first, onOpen = { act(it.action) }, modifier)
        }

    if (search.anchored) {
        ExpandedDockedSearchBar(state = state, inputField = inputField) { results(groups, Modifier) }
    } else {
        HeightOnlyBar(state)
        ExpandedFullScreenSearchBar(
            state = state,
            inputField = { BeforeFold { beforeFold -> Box(beforeFold.fillMaxWidth(), propagateMinConstraints = true) { inputField() } } },
        ) {
            HoldUntilFoldsRead()
            SearchSpread(groups, searching = text.text.isNotBlank(), results)
        }
    }
}

@Composable
private fun SearchField(
    search: AppSearch,
    onSearch: () -> Unit,
) {
    val text = search.text
    val expanded = search.state.currentValue == SearchBarValue.Expanded

    SearchBarDefaults.InputField(
        textFieldState = text,
        searchBarState = search.state,
        onSearch = { onSearch() },
        modifier = Modifier.shortcutListKey(asButton = !expanded),
        placeholder = { Text(stringResource(R.string.search_placeholder), maxLines = 1, overflow = TextOverflow.Ellipsis) },
        leadingIcon = {
            if (expanded) {
                IconButton(onClick = search::close, modifier = Modifier.offset(x = -FIELD_ICON_PULL)) {
                    Icon(painterResource(R.drawable.ic_arrow_back), contentDescription = stringResource(R.string.search_close))
                }
            } else {
                Icon(painterResource(R.drawable.ic_search), contentDescription = null)
            }
        },
        trailingIcon = {
            if (expanded && text.text.isNotEmpty()) {
                IconButton(onClick = { text.clearText() }, modifier = Modifier.offset(x = FIELD_ICON_PULL)) {
                    Icon(painterResource(R.drawable.ic_close), contentDescription = stringResource(R.string.search_clear))
                }
            }
        },
    )
}

/** Full-screen results keep to the page before a book's fold, or spread across both pages where each has room ([spreadGroups]). */
@Composable
private fun SearchSpread(
    groups: List<SearchGroup>,
    searching: Boolean,
    results: @Composable (List<SearchGroup>, Modifier) -> Unit,
) {
    var span by remember { mutableStateOf<PageSpan?>(null) }

    BoxWithConstraints(Modifier.fillMaxWidth().onPageSpan { span = it }) {
        val fold = spreadFold(maxWidth, span)
        val (before, after) = spreadGroups(groups, searching)

        if (fold != null && before.isNotEmpty() && after.isNotEmpty()) {
            Row {
                results(before, Modifier.width(fold.start).semantics { isTraversalGroup = true })
                results(after, Modifier.weight(1f).padding(start = fold.end - fold.start).semantics { isTraversalGroup = true })
            }
        } else {
            BeforeFold { beforeFold -> results(groups, beforeFold) }
        }
    }
}

internal class SearchGoalSwitch(
    private val appScope: CoroutineScope,
    private val switch: suspend (UUID) -> Boolean?,
) : ViewModel() {
    val visit = Visit()
    val failed = visit.outcome<Unit>()

    fun switchTo(goalId: UUID) {
        val asked = visit.number
        appScope.launch {
            if (switch(goalId) == false) failed.send(asked, Unit)
        }
    }
}

/** Where Continue leads: [Open] today's next step, or Learn itself with no route; or that it didn't open. */
internal sealed interface Continued {
    data class Open(
        val route: AppRoute?,
    ) : Continued

    data object Failed : Continued
}

class SearchViewModel(
    private val stops: GoalStopStore,
) : ViewModel() {
    private var opening = false

    /** This visit to the page search shows on: where Continue leads shows only on it. */
    val visit = Visit()

    internal val continued = visit.outcome<Continued>()

    /** Opens the goal's next stop as a tap on Learn does; a stop that changed meanwhile leads to Learn, which shows what's next. */
    internal fun continueStop(stop: StopRef) {
        if (opening) return
        val started = visit.number
        opening = true
        viewModelScope.launch {
            try {
                when (val result = stops.start(stop)) {
                    is MutationResult.Done -> continued.send(started, Continued.Open((result.value as? StopStart.Open)?.route))
                    is MutationResult.Failed -> continued.send(started, Continued.Failed)
                    MutationResult.Obsolete -> Unit
                }
            } finally {
                opening = false
            }
        }
    }
}

/**
 * The groups follow the words as typed; the server's results (the catalog, and the plan and mocks
 * reads they need) wait for two characters and a moment after the last key, as main's do.
 */
@OptIn(FlowPreview::class)
@Composable
private fun rememberSearchGroups(
    app: AppContainer,
    text: TextFieldState,
): List<SearchGroup> {
    var settled by rememberSaveable { mutableStateOf("") }

    LaunchedEffect(text) {
        snapshotFlow { text.text.toString().trim() }
            .debounce { if (it.length < MIN_SERVER_QUERY) 0 else QUERY_SETTLE_MS }
            .collect { settled = it.takeIf { query -> query.length >= MIN_SERVER_QUERY }.orEmpty() }
    }

    val session by app.sessions.state.collectAsStateWithLifecycle()
    val summary by app.learnerSummary.summary.collectShown()
    val value = summary.value
    val language = currentLocale().language
    val activeGoalId = value?.activeGoalId ?: value?.goals?.firstOrNull()?.id
    val reading = settled.isNotEmpty()

    val catalog =
        if (reading) {
            app.catalog.search[CatalogQuery(language, settled)]
                .collectShown()
                .value.value
        } else {
            null
        }
    val people =
        if (reading) {
            app.people.search[settled]
                .collectShown()
                .value.value
                .orEmpty()
        } else {
            emptyList()
        }
    val syllabus =
        if (reading && activeGoalId != null) {
            app.plans.syllabus[activeGoalId]
                .collectShown()
                .value.value
        } else {
            null
        }
    val mocks = if (reading && activeGoalId != null && value?.places?.exam == true) searchedMocks(app.exams, activeGoalId) else emptyList()

    return searchGroups(
        text.text.toString().trim(),
        SearchSources(
            summary = value,
            signedIn = session !is SessionState.SignedOut,
            catalog = catalog,
            people = people,
            syllabus = syllabus,
            mocks = mocks,
        ),
    )
}

/** The exam goal's finished mocks, which search finds by their names, from the exam page's read. */
@Composable
internal fun searchedMocks(
    exams: ExamStore,
    goalId: UUID,
): List<ExamMockSummary> =
    exams.exam[goalId]
        .collectShown()
        .value.value
        ?.mocks
        .orEmpty()

/**
 * [highlighted] is what Enter opens, shown on its tint as main's palette highlights it. New [words] start at their first
 * match. A lazy list follows its first row when others land above it, as the server's do, so one still at its top is held there.
 */
@Composable
private fun SearchResults(
    groups: List<SearchGroup>,
    words: String,
    highlighted: SearchItem?,
    onOpen: (SearchItem) -> Unit,
    modifier: Modifier = Modifier,
) {
    val locale = currentLocale()
    val label = MaterialTheme.typography.labelMedium
    val list = key(words) { rememberLazyListState() }

    SideEffect { if (!list.canScrollBackward) list.requestScrollToItem(0) }

    LazyColumn(modifier.fillMaxSize(), state = list) {
        groups.forEach { group ->
            item(key = "group-${group.id}", contentType = "header") {
                Text(
                    group.label,
                    modifier =
                        Modifier
                            .padding(start = LIST_ITEM_INSET, end = LIST_ITEM_INSET, top = 14.dp, bottom = 6.dp)
                            .semantics {
                                heading()
                                contentDescription = group.label
                            },
                    color = MaterialTheme.zoonk.faint,
                    style = label,
                )
            }

            itemsIndexed(group.items, key = { _, item -> "${group.id}/${item.id}" }, contentType = { _, _ -> "item" }) { index, item ->
                Column {
                    ListDivider()
                    ListRow(
                        headline = { Text(item.label, maxLines = 2, overflow = TextOverflow.Ellipsis) },
                        onClick = { onOpen(item) },
                        highlighted = item == highlighted,
                        // The search view is on the tint a highlighted row has elsewhere.
                        highlightColor = MaterialTheme.colorScheme.surfaceContainerHighest,
                        leading = {
                            val face = item.face
                            if (face ==
                                null
                            ) {
                                MarkIcon(item.icon)
                            } else {
                                Box(Modifier.size(rowMarkSize()), contentAlignment = Alignment.Center) {
                                    Buddy(
                                        face.look(),
                                        Modifier.wrapContentSize(unbounded = true).size(rowMarkSize() * FACE_SCALE),
                                        crop = BuddyCrop.Face,
                                    )
                                }
                            }
                        },
                        supporting =
                            item.detail?.let { detail ->
                                { Text(detail.replaceFirstChar { it.titlecase(locale) }, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                            },
                        meta = item.meta?.let { meta -> { Text(meta) } },
                        chevron = false,
                    )
                }
            }
        }
    }
}

/** The buddy's face a little larger than a row's symbol, in the symbol's place, as main's palette draws it. */
private const val FACE_SCALE = 1.25f

private const val QUERY_SETTLE_MS = 250L
private const val MIN_SERVER_QUERY = 2

/** Material's field sets its back arrow and clear button 4dp inside the edges the results' marks and dividers keep. */
private val FIELD_ICON_PULL = 4.dp
