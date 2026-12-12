package com.zoonk.android.feature.mistakes

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.recode
import com.zoonk.android.data.value
import com.zoonk.android.feature.language.PatternRow
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.feature.questions.ItemSetText
import com.zoonk.android.feature.questions.ItemSupport
import com.zoonk.android.feature.questions.ItemText
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.questions.savedAnswerText
import com.zoonk.android.feature.session.StepOpenFailed
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.CountTab
import com.zoonk.android.ui.components.CountTabs
import com.zoonk.android.ui.components.DisclosureRow
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MarkedLine
import com.zoonk.android.ui.components.MistakeAnswer
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.scaffold.BottomBar
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.GoalMistakePatternPattern
import com.zoonk.api.models.Mistake
import com.zoonk.api.models.MistakeCause
import com.zoonk.api.models.MistakeList
import com.zoonk.api.models.MistakeStatus
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.Duration.Companion.milliseconds

@Composable
fun MistakesNotebookScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val summary by app.learnerSummary.summary.collectShown()
    val read = summary.value
    val goal = read?.let { it.goals.firstOrNull { goal -> goal.id == it.activeGoalId } }

    PageScaffold(
        onBack = { navigator.back() },
        title = { Text(stringResource(R.string.mistakes_notebook_title), maxLines = 1, overflow = TextOverflow.Ellipsis) },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when {
                goal != null -> {
                    Notebook(goal.id, app.mistakesNotebook, navigator, read.nextChangeAt)
                }

                summary is LoadState.Failed -> {
                    val scope = rememberCoroutineScope()
                    LoadFailedMessage(onRetry = { scope.launch { app.learnerSummary.summary.refresh() } })
                }

                read != null -> {
                    LaunchedEffect(Unit) { navigator.showRoot(AppTab.Today) }
                }

                else -> {
                    PageLoading()
                }
            }
        }
    }
}

@Composable
internal fun Notebook(
    goalId: UUID,
    store: MistakesNotebookStore,
    navigator: AppNavigator,
    nextChangeAt: Long? = null,
) {
    val lesson = viewModel(key = "notebook-lesson-$goalId") { NotebookLessonViewModel(store) }
    VisitOf(lesson.visit)
    ActOn(lesson.opened) { navigator.open(AppRoute.Lesson(it.toString())) }

    var tab by rememberSaveable(goalId) { mutableStateOf(NotebookTab.Open) }
    // Each list keeps what's open in it and where it's scrolled, under the tabs or on its own page of a book.
    val toFix = rememberListMemory()
    val fixedOnes = rememberListMemory()
    val unavailable = rememberListMemory()
    var span by remember { mutableStateOf<PageSpan?>(null) }
    val open by store.notebooks[NotebookKey(goalId, NotebookTab.Open)].collectShown()
    val availability = open.value?.availability
    val ready = availability?.ready ?: 0L
    val resume = availability?.resume == true
    val hasMainAction = ready > 0 || resume
    val memory =
        when (tab) {
            NotebookTab.Open -> toFix
            NotebookTab.Fixed -> fixedOnes
            NotebookTab.Unavailable -> unavailable
        }

    Column {
        BoxWithConstraints(Modifier.weight(1f).onPageSpan { span = it }) {
            val fold = spreadFold(maxWidth, span)
            val beforeFold = pageFold(maxWidth, span)?.start
            val wide = beforeFold == null && maxWidth >= INBOX_WIDTH
            val history = tab == NotebookTab.Unavailable

            // The first list keeps its place either way, so what's open in it stays as the book opens or closes.
            Row(Modifier.fillMaxSize()) {
                NotebookList(
                    goalId = goalId,
                    tab = if (fold == null) tab else NotebookTab.Open,
                    store = store,
                    lesson = lesson,
                    navigator = navigator,
                    memory = if (fold == null) memory else toFix,
                    nextChangeAt = nextChangeAt,
                    hero = true,
                    onTab = if (fold == null) ({ tab = it }) else null,
                    wide = wide,
                    hasMainAction = hasMainAction,
                    modifier = beforeFold?.let { Modifier.width(it) } ?: Modifier.weight(1f),
                )
                if (fold != null) {
                    NotebookList(
                        goalId = goalId,
                        tab = if (history) NotebookTab.Unavailable else NotebookTab.Fixed,
                        store = store,
                        lesson = lesson,
                        navigator = navigator,
                        memory = if (history) unavailable else fixedOnes,
                        nextChangeAt = nextChangeAt,
                        hero = false,
                        onTab = { tab = it },
                        wide = false,
                        hasMainAction = hasMainAction,
                        modifier = Modifier.weight(1f).padding(start = fold.end - fold.start),
                    )
                }
            }
        }
        if (hasMainAction) {
            BottomBar {
                TaskActions { main ->
                    Button(onClick = { navigator.open(AppRoute.MistakePractice()) }, modifier = main) {
                        Text(
                            if (resume) {
                                stringResource(R.string.mistakes_continue_practice)
                            } else {
                                pluralStringResource(
                                    R.plurals.mistakes_practice_count,
                                    ready.toInt(),
                                    formatNumber(ready.toDouble(), currentLocale()),
                                )
                            },
                        )
                    }
                }
            }
        }
    }
}

private class NotebookLessonViewModel(
    private val store: MistakesNotebookStore,
) : ViewModel() {
    private var request: Job? = null

    var busy by mutableStateOf<UUID?>(null)
        private set

    var failed by mutableStateOf(emptySet<UUID>())
        private set

    val visit =
        Visit {
            request?.cancel()
            failed = emptySet()
            busy = null
        }
    val opened = visit.outcome<UUID>()

    fun open(mistake: Mistake) {
        if (busy == mistake.id) return
        request?.cancel()
        failed -= mistake.id
        opened.clear()
        val started = visit.number
        val lesson = mistake.lesson
        if (lesson != null) {
            busy = null
            opened.send(started, lesson.id)
            return
        }

        busy = mistake.id
        request =
            viewModelScope.launch {
                val result = store.openLesson(mistake.id)
                ensureActive()
                when (result) {
                    is MutationResult.Done -> {
                        opened.send(started, result.value)
                    }

                    is MutationResult.Failed -> {
                        failed += mistake.id
                    }

                    MutationResult.Obsolete -> {}
                }
                busy = null
            }
    }
}

@Composable
private fun NotebookList(
    goalId: UUID,
    tab: NotebookTab,
    store: MistakesNotebookStore,
    lesson: NotebookLessonViewModel,
    navigator: AppNavigator,
    memory: ListMemory,
    nextChangeAt: Long?,
    hero: Boolean,
    onTab: ((NotebookTab) -> Unit)?,
    wide: Boolean,
    hasMainAction: Boolean,
    modifier: Modifier,
) {
    val key = NotebookKey(goalId, tab)
    val loaded by key(key) { store.notebooks[key].collectShown() }
    val pattern by store.patterns[goalId].collectShown()
    val scope = rememberCoroutineScope()
    var loadingMore by remember(key) { mutableStateOf(false) }
    var moreFailed by remember(key) { mutableStateOf(false) }
    var lastLoaded by remember(goalId) { mutableStateOf<MistakeList?>(null) }

    // What's ready to practice changes at the learner's day change, with no write to mark it.
    LaunchedEffect(nextChangeAt, key) {
        nextChangeAt ?: return@LaunchedEffect
        delay((nextChangeAt - System.currentTimeMillis()).coerceAtLeast(0).milliseconds)
        store.notebooks[key].invalidate()
    }

    val list = loaded.value
    SideEffect { if (list != null) lastLoaded = list }
    val head = list ?: lastLoaded
    if (head == null) {
        Box(modifier) {
            if (loaded is LoadState.Failed) {
                LoadFailedMessage(onRetry = { scope.launch { store.notebooks[key].refresh() } }, inBar = !hasMainAction)
            } else {
                PageLoading()
            }
        }
        return
    }

    val page =
        NotebookPage(
            head = head,
            list = list,
            failed = loaded is LoadState.Failed,
            tab = tab,
            pattern = pattern.value?.pattern?.takeIf { tab == NotebookTab.Open },
            loadingMore = loadingMore,
            moreFailed = moreFailed,
        )
    val keys = page.groups.map { it.groupKey() }
    val selectedKey = memory.picked?.takeIf { it in keys } ?: keys.firstOrNull()
    // Narrow, each skill opens and closes on its own, so opening one never moves the row tapped.
    val opened = memory.opened ?: listOfNotNull(keys.firstOrNull())
    val actions =
        NotebookActions(
            onTab = { onTab?.invoke(it) },
            onPick = { groupKey, open ->
                if (open) memory.picked = groupKey
                memory.opened = opened.filter { it != groupKey } + listOfNotNull(groupKey.takeIf { open })
            },
            onRetry = { scope.launch { store.notebooks[key].refresh() } },
            onPattern = { navigator.open(AppRoute.Pattern(it.toString())) },
            onPracticeSkill = { navigator.open(AppRoute.MistakePractice(it.toString())) },
            lesson = lesson,
            onMore = {
                scope.launch {
                    loadingMore = true
                    moreFailed = !store.more(key)
                    loadingMore = false
                }
            },
        )

    val lead = NotebookLead(hero, tabs = onTab != null)
    Box(modifier) {
        if (wide && page.groups.isNotEmpty()) {
            WideNotebook(page, actions, lead, selectedKey, memory.scroll)
        } else {
            NarrowNotebook(page, actions, lead, opened.toSet(), memory.scroll)
        }
    }
}

/** What's open in one of the notebook's lists and where it's scrolled: [opened] is null until a fold is tapped. */
private class ListMemory(
    val scroll: LazyListState,
    picked: MutableState<String?>,
    opened: MutableState<List<String>?>,
) {
    var picked by picked
    var opened by opened
}

@Composable
private fun rememberListMemory(): ListMemory {
    val scroll = rememberLazyListState()
    val picked = rememberSaveable { mutableStateOf<String?>(null) }
    val opened = rememberSaveable { mutableStateOf<List<String>?>(null) }
    return remember(scroll) { ListMemory(scroll, picked, opened) }
}

private class NotebookPage(
    /** The counts and availability: the same on every tab, so a tab that's loading keeps showing them. */
    val head: MistakeList,
    val list: MistakeList?,
    val failed: Boolean,
    val tab: NotebookTab,
    val pattern: GoalMistakePatternPattern?,
    val loadingMore: Boolean,
    val moreFailed: Boolean,
) {
    val groups: List<List<Mistake>> =
        list
            ?.`data`
            .orEmpty()
            .groupBy { it.skill?.id }
            .values
            .toList()
    val words: TrueFalseWords = head.trueFalseLabels.recode()
}

/** What leads a list: the notebook's [hero], then the [tabs] or the list's own title. */
private class NotebookLead(
    val hero: Boolean,
    val tabs: Boolean,
)

private class NotebookActions(
    val onTab: (NotebookTab) -> Unit,
    val onPick: (groupKey: String, open: Boolean) -> Unit,
    val onRetry: () -> Unit,
    val onPattern: (UUID) -> Unit,
    val onPracticeSkill: (UUID) -> Unit,
    val lesson: NotebookLessonViewModel,
    val onMore: () -> Unit,
)

@Composable
private fun NarrowNotebook(
    page: NotebookPage,
    actions: NotebookActions,
    lead: NotebookLead,
    open: Set<String>,
    listState: LazyListState,
) {
    LazyColumn(Modifier.fillMaxSize(), listState, pagePadding()) {
        notebookHead(page, actions, lead)
        notebookBody(page, actions) {
            Column(Modifier.bleed(LIST_ITEM_INSET)) {
                page.groups.forEachIndexed { index, group ->
                    if (index > 0) ListDivider()
                    val groupKey = group.groupKey()
                    DisclosureRow(
                        title = group.skillName(),
                        expanded = groupKey in open,
                        onExpandedChange = { actions.onPick(groupKey, it) },
                        leading = group.fixedMark(),
                        meta = if (page.tab == NotebookTab.Unavailable) null else ({ group.Dots() }),
                    ) { Entries(group, page, actions) }
                }
            }
        }
        notebookMore(page, actions)
    }
}

@Composable
private fun WideNotebook(
    page: NotebookPage,
    actions: NotebookActions,
    lead: NotebookLead,
    selectedKey: String?,
    listState: LazyListState,
) {
    val padding = pagePadding()

    Row(Modifier.fillMaxSize()) {
        LazyColumn(
            Modifier.width(SKILLS_WIDTH).fillMaxSize(),
            listState,
            contentPadding = padding,
        ) {
            notebookHead(page, actions, lead)
            notebookBody(page, actions) {
                Column(Modifier.bleed(LIST_ITEM_INSET)) {
                    page.groups.forEachIndexed { index, group ->
                        if (index > 0) ListDivider()
                        val groupKey = group.groupKey()
                        ListRow(
                            headline = { Text(group.skillName()) },
                            modifier = Modifier.semantics { selected = groupKey == selectedKey },
                            onClick = { actions.onPick(groupKey, true) },
                            highlighted = groupKey == selectedKey,
                            leading = group.fixedMark(),
                            meta = if (page.tab == NotebookTab.Unavailable) null else ({ group.Dots() }),
                            chevron = false,
                        )
                    }
                }
            }
            notebookMore(page, actions)
        }
        VerticalDivider()
        page.groups.firstOrNull { it.groupKey() == selectedKey }?.let { group ->
            val name = group.skillName()
            LazyColumn(Modifier.weight(1f).fillMaxSize().semantics { paneTitle = name }, contentPadding = padding) {
                item { Box(Modifier.widthIn(max = ENTRIES_WIDTH)) { Entries(group, page, actions) } }
            }
        }
    }
}

private fun LazyListScope.notebookBody(
    page: NotebookPage,
    actions: NotebookActions,
    groups: @Composable () -> Unit,
) {
    item {
        Box(Modifier.padding(top = ITEM_GAP)) {
            when {
                page.list == null && page.failed -> {
                    LoadFailedMessage(onRetry = actions.onRetry, inBar = false)
                }

                page.list == null -> {
                    PageLoading(Modifier.padding(vertical = 24.dp))
                }

                page.groups.isEmpty() -> {
                    if (page.pattern == null) EmptyNotebook(page.tab)
                }

                else -> {
                    groups()
                }
            }
        }
    }
}

private fun LazyListScope.notebookHead(
    page: NotebookPage,
    actions: NotebookActions,
    lead: NotebookLead,
) {
    // The same items with or without the hero, so a list's scroll keeps its place as the book opens or closes. Each
    // item brings its own gap: a list's spacing would also follow the hero's empty slot.
    item {
        if (lead.hero) {
            Column(Modifier.padding(bottom = ITEM_GAP), verticalArrangement = Arrangement.spacedBy(ITEM_GAP)) {
                PageTitleRow(stringResource(R.string.mistakes_notebook_title))
                MistakesTally(open = page.head.counts.open, fixed = page.head.counts.fixed)
            }
        }
    }
    item { NotebookTabs(page, lead, actions.onTab) }
    if (page.tab == NotebookTab.Unavailable && page.groups.isNotEmpty()) {
        item {
            Text(
                stringResource(R.string.mistakes_unavailable_reason),
                Modifier.padding(top = ITEM_GAP),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
    page.pattern?.let { pattern ->
        item {
            PatternRow(
                typos = pattern.kind == GoalMistakePatternPattern.Kind.TYPOS,
                title = pattern.title,
                onOpen = { actions.onPattern(pattern.id) },
                modifier = Modifier.padding(top = ITEM_GAP).bleed(LIST_ITEM_INSET),
            )
        }
    }
}

private fun LazyListScope.notebookMore(
    page: NotebookPage,
    actions: NotebookActions,
) {
    if (page.list?.pagination?.nextCursor == null) return
    item {
        Column(Modifier.padding(top = ITEM_GAP), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (page.moreFailed) {
                Text(
                    stringResource(R.string.mistakes_more_failed),
                    Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            OutlinedButton(busy = page.loadingMore, onClick = actions.onMore) { Text(stringResource(R.string.mistakes_show_more)) }
        }
    }
}

@Composable
private fun NotebookTabs(
    page: NotebookPage,
    lead: NotebookLead,
    onTab: (NotebookTab) -> Unit,
) {
    val tabs =
        buildList {
            if (lead.hero) add(NotebookTab.Open)
            if (lead.tabs) {
                add(NotebookTab.Fixed)
                if (page.head.counts.unavailable > 0 || page.tab == NotebookTab.Unavailable) add(NotebookTab.Unavailable)
            }
        }
    val labels =
        tabs.map {
            when (it) {
                NotebookTab.Open -> stringResource(R.string.mistakes_tab_open)
                NotebookTab.Fixed -> stringResource(R.string.mistakes_tab_fixed)
                NotebookTab.Unavailable -> stringResource(R.string.mistakes_tab_unavailable)
            }
        }
    if (tabs.size == 1) {
        Text(labels.single(), Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
    } else {
        CountTabs(
            tabs = labels.map { CountTab(it) },
            selected = tabs.indexOf(page.tab),
            onPick = { onTab(tabs[it]) },
        )
    }
}

@Composable
private fun EmptyNotebook(tab: NotebookTab) {
    val message =
        when (tab) {
            NotebookTab.Open -> R.string.mistakes_empty_open
            NotebookTab.Fixed -> R.string.mistakes_empty_fixed
            NotebookTab.Unavailable -> R.string.mistakes_empty_unavailable
        }
    Text(
        stringResource(message),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
private fun List<Mistake>.Dots() = MistakeDots(size, fixed = first().status == MistakeStatus.FIXED)

private fun List<Mistake>.fixedMark(): (@Composable () -> Unit)? = if (first().status == MistakeStatus.FIXED) ({ DoneMark() }) else null

@Composable
private fun Entries(
    group: List<Mistake>,
    page: NotebookPage,
    actions: NotebookActions,
) {
    Column {
        group.forEachIndexed { index, mistake ->
            if (index > 0) HorizontalDivider()
            val setId = mistake.snapshot.set?.id
            MistakeEntry(
                mistake = mistake,
                words = page.words,
                continued =
                    setId != null && group
                        .getOrNull(index - 1)
                        ?.snapshot
                        ?.set
                        ?.id == setId,
                actions = actions,
                modifier = Modifier.padding(vertical = 16.dp),
            )
        }
    }
}

@Composable
private fun MistakeEntry(
    mistake: Mistake,
    words: TrueFalseWords,
    continued: Boolean,
    actions: NotebookActions,
    modifier: Modifier = Modifier,
) {
    val snapshot = mistake.snapshot
    val skillId = mistake.skill?.id?.takeIf { mistake.practiceAvailable }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        mistake.cause?.let { CauseLabel(it) }
        snapshot.set?.let { ItemSetText(it.recode(), continued = continued) }
        ItemSupport(
            context = snapshot.context,
            image = snapshot.image?.recode(),
            visual = snapshot.visual?.recode(),
            contextStyle = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
        )
        RichText(snapshot.question, style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium))
        snapshot.answer?.let { savedAnswerText(it, words, snapshot.format) }?.let {
            if (snapshot.format in
                WRITTEN_ANSWER_FORMATS
            ) {
                MistakeAnswer(it, right = false)
            } else {
                MistakeAnswer(right = false) { ItemLine(it) }
            }
        }
        snapshot.correctAnswer?.let { savedAnswerText(it, words, snapshot.format) }?.let {
            if (snapshot.format == "typed") MistakeAnswer(it, right = true) else MistakeAnswer(right = true) { ItemLine(it) }
        }
        snapshot.explanation?.let {
            ItemText(it, style = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant))
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), itemVerticalAlignment = Alignment.CenterVertically) {
            skillId?.let {
                OutlinedButton(
                    onClick = { actions.onPracticeSkill(it) },
                ) { Text(stringResource(R.string.mistakes_practice_topic)) }
            }
            TextButton(
                onClick = { actions.lesson.open(mistake) },
                busy = actions.lesson.busy == mistake.id,
                edge = if (skillId == null) ButtonEdge.Start else null,
                leadingIcon = { ButtonIcon(R.drawable.ic_menu_book) },
            ) { Text(stringResource(R.string.mistakes_open_lesson)) }
        }
        if (mistake.id in actions.lesson.failed) {
            StepOpenFailed()
        }
    }
}

@Composable
private fun CauseLabel(
    cause: MistakeCause,
    modifier: Modifier = Modifier,
) {
    val label = causeLabel(cause)

    MarkedLine(
        firstLine = MaterialTheme.typography.labelMedium,
        // A gap is something still to learn, so it gets the attention color; the others stay quiet.
        mark = {
            MarkIcon(
                cause.icon,
                tint =
                    if (cause ==
                        MistakeCause.GAP
                    ) {
                        MaterialTheme.zoonk.energy
                    } else {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    },
            )
        },
        modifier = modifier,
    ) {
        Text(
            label,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelMedium,
        )
    }
}

@Composable
private fun causeLabel(cause: MistakeCause): String {
    return stringResource(
        when (cause) {
            MistakeCause.UNKNOWN_DEFAULT_OPEN_API -> return ""
            MistakeCause.GAP -> R.string.mistakes_cause_gap
            MistakeCause.MISREAD -> R.string.mistakes_cause_misread
            MistakeCause.TRAP -> R.string.mistakes_cause_trap
            MistakeCause.TIME -> R.string.mistakes_cause_time
            MistakeCause.GUESS -> R.string.mistakes_cause_guess
        },
    )
}

@get:DrawableRes
private val MistakeCause.icon: Int
    get() =
        when (this) {
            MistakeCause.UNKNOWN_DEFAULT_OPEN_API -> R.drawable.ic_lightbulb
            MistakeCause.GAP -> R.drawable.ic_lightbulb
            MistakeCause.MISREAD -> R.drawable.ic_visibility
            MistakeCause.TRAP -> R.drawable.ic_warning
            MistakeCause.TIME -> R.drawable.ic_timer
            MistakeCause.GUESS -> R.drawable.ic_back_hand
        }

@Composable
private fun List<Mistake>.skillName(): String = first().skill?.name ?: stringResource(R.string.mistakes_other_questions)

private fun List<Mistake>.groupKey(): String = first().skill?.id?.toString() ?: "none"

private val ITEM_GAP = 24.dp
private val TOGGLE_HEIGHT = 32.dp
private val INBOX_WIDTH = 840.dp
private val SKILLS_WIDTH = 400.dp
private val ENTRIES_WIDTH = 720.dp

/**
 * Words the learner typed or said are plain text, as is a typed question's accepted answer, so
 * `__init__` keeps its underscores; other answers are item text with their math.
 */
private val WRITTEN_ANSWER_FORMATS = setOf("spoken", "spokenAnswer", "typed", "typedAnswer")
