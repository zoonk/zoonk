package com.zoonk.android.feature.speaking

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.conversation.CallLimitMessage
import com.zoonk.android.feature.conversation.CallStar
import com.zoonk.android.feature.conversation.bandRange
import com.zoonk.android.feature.conversation.offeredLimit
import com.zoonk.android.feature.conversation.taskMinutes
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.limitLifted
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.PageWithSupportingPane
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.api.models.CallHistory
import com.zoonk.api.models.CallTime
import com.zoonk.api.models.PastCall
import com.zoonk.api.models.UnitCall
import com.zoonk.api.models.UnitCalls
import kotlinx.coroutines.launch
import java.time.ZoneId
import kotlin.time.toJavaInstant

@Composable
fun SpeakingScreen(
    route: AppRoute.Speaking,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val summary by app.learnerSummary.summary.collectShown()
    if (summary is LoadState.Failed) {
        val scope = rememberCoroutineScope()
        TabRootScaffold { padding ->
            LoadFailedMessage(onRetry = { scope.launch { app.learnerSummary.summary.refresh() } }, modifier = Modifier.padding(padding))
        }
        return
    }
    val goal = summary.value?.activeGoalId
    if (goal == null || summary.value?.places?.speaking != true) {
        LaunchedEffect(summary.value) {
            if (summary.value != null) {
                navigator.showRoot(AppTab.Today)
                if (summary.value?.places?.exam == true) navigator.open(AppRoute.Exam())
            }
        }
        PageLoading()
        return
    }

    key(goal) {
        val scope = rememberCoroutineScope()
        val units = app.speaking.units[goal]
        val state by units.collectShown()
        val history = app.speaking.history[goal]
        val past by history.collectShown()
        ResourceScaffold(
            state = state,
            onBack = { navigator.back() },
            onRetry = { scope.launch { units.refresh() } },
            onGoHome = { navigator.showRoot(AppTab.Today) },
        ) { calls ->
            val expandedTask = rememberSaveable(goal, route.task) { mutableStateOf(route.task) }
            val paper = app.speaking.paper(goal)
            val read = if (calls.hasPaper) paper.collectShown().value else LoadState.Idle
            val tasks = (read.value as? SpeakingRead.Paper)?.paper?.tasks.orEmpty()
            SpeakingHub(
                calls,
                past,
                navigator::open,
                retry = { scope.launch { history.refresh() } },
                more = { app.speaking.more(goal) },
                route = route,
                showPause = tasks.none { it.key == expandedTask.value },
                paper = {
                    if (calls.hasPaper) {
                        val context = LocalContext.current
                        when (val value = read.value) {
                            is SpeakingRead.Paper -> {
                                SpeakingPaperSection(
                                    value.paper,
                                    goal,
                                    route.task,
                                    navigator::open,
                                    { openWebPage(context, it) },
                                    title = stringResource(R.string.speaking_exam),
                                    pausedAtHub = calls.call.paused,
                                    expandedTask = expandedTask,
                                )
                            }

                            SpeakingRead.NotLanguage -> {}

                            null -> {
                                if (read is LoadState.Failed) {
                                    LoadFailedMessage(
                                        onRetry = { scope.launch { paper.refresh() } },
                                    )
                                } else {
                                    PageLoading()
                                }
                            }
                        }
                    }
                },
            )
        }
    }
}

@Composable
internal fun SpeakingHub(
    calls: UnitCalls,
    past: LoadState<CallHistory>,
    open: (AppRoute) -> Unit,
    retry: () -> Unit,
    more: suspend () -> Boolean,
    route: AppRoute.Speaking = AppRoute.Speaking(),
    showPause: Boolean = true,
    paper: @Composable () -> Unit,
) {
    var showAll by rememberSaveable { mutableStateOf(false) }
    val goal = calls.goalId.toString()
    TabRootScaffold { padding ->
        PageWithSupportingPane(
            modifier = Modifier.padding(padding),
            supportingPane =
                if (past.value?.items.isNullOrEmpty()) {
                    null
                } else {
                    (
                        {
                            LazyColumn(contentPadding = pagePadding()) { history(past, open, retry, more) }
                        }
                    )
                },
        ) { beside ->
            val list = rememberLazyListState()
            var requested by rememberSaveable(route) { mutableStateOf(true) }
            val earlier = if (showAll) calls.earlier else calls.earlier.take(EARLIER_LIMIT)
            val showMore = earlier.size < calls.earlier.size
            val paperIndex =
                2 + earlier.size + listOf(calls.current != null, earlier.isNotEmpty(), showMore, calls.mock != null).count { it }
            LaunchedEffect(route, past.value, beside) {
                if (!requested) return@LaunchedEffect
                if (route.task != null && calls.hasPaper) {
                    list.scrollToItem(paperIndex)
                } else if (route.history) {
                    if (past.value == null) return@LaunchedEffect
                    if (!beside) list.scrollToItem(if (calls.hasPaper) paperIndex + 1 else paperIndex)
                }
                requested = false
            }
            LazyColumn(
                state = list,
                modifier = Modifier.fillMaxSize(),
                horizontalAlignment = Alignment.CenterHorizontally,
                contentPadding = pagePadding(),
            ) {
                item("title") {
                    Column(Modifier.pageItem(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        PageTitleRow(stringResource(R.string.navigation_speaking))
                        TimeLeft(calls, open, showPause)
                        if (!calls.call.paused && calls.call.limit == null) SectionHeader(stringResource(R.string.speaking_now))
                    }
                }
                calls.current?.let { unit ->
                    item("current") { UnitRow(calls, unit, true, open) }
                }
                item("choose") {
                    Column(Modifier.pageItem()) {
                        ListRow(
                            headline = { Text(stringResource(R.string.speaking_choose)) },
                            modifier = Modifier.bleed(LIST_ITEM_INSET),
                            leading = { MarkIcon(R.drawable.ic_edit) },
                            onClick = { open(AppRoute.Call("personal", goal)) },
                        )
                        calls.personal?.let { last ->
                            HorizontalDivider()
                            ListRow(
                                headline = { Text(last.title) },
                                modifier = Modifier.bleed(LIST_ITEM_INSET),
                                leading = { MarkIcon(R.drawable.ic_call) },
                                onClick = { open(AppRoute.Call("personal", goal, scenarioId = last.scenarioId.toString())) },
                            )
                        }
                    }
                }
                if (calls.earlier.isNotEmpty()) {
                    item("earlier") { SectionHeader(stringResource(R.string.speaking_earlier), modifier = Modifier.section()) }
                    items(
                        earlier,
                        key = { it.chapterId },
                        contentType = { "unit" },
                    ) {
                        UnitRow(calls, it, false, open)
                    }
                    if (showMore) {
                        item("all") { OutlinedButton(onClick = { showAll = true }) { Text(stringResource(R.string.speaking_show_more)) } }
                    }
                }
                calls.mock?.let { exam ->
                    item("mock") { SpeakingMockCard(exam, calls.goalId, false, open, Modifier.section(), showStart = !calls.call.paused) }
                }
                if (calls.hasPaper) item("paper") { Column(Modifier.section()) { paper() } }
                if (!beside) history(past, open, retry, more)
            }
        }
    }
}

@Composable
private fun TimeLeft(
    calls: UnitCalls,
    open: (AppRoute) -> Unit,
    showPause: Boolean,
) {
    val time = calls.time
    val limit = calls.call.offeredLimit()
    if (time != null) {
        val period = if (time.period == CallTime.Period.DAY) R.string.speaking_left_today else R.string.speaking_left_month
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            val text = stringResource(period, formatDuration(time.seconds, currentLocale(), wholeMinutes = true))
            Readout(text, style = MaterialTheme.typography.displaySmall)
            Meter(time.seconds.toFloat() / time.limit, contentDescription = text)
            if (limit == null) {
                time.resetsAt?.let {
                    val date = it.toJavaInstant().atZone(ZoneId.systemDefault()).toLocalDate()
                    Text(
                        stringResource(R.string.limit_readout_on, formatDate(date, currentLocale(), DateStyle.DayMonth)),
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
        }
    }
    if (calls.call.paused) {
        if (showPause) CallsPaused()
    } else if (limit != null && !limitLifted(limit)) {
        CallLimitMessage(limit, { open(AppRoute.Login) }, { open(AppRoute.Subscription) })
    }
}

@Composable
private fun UnitRow(
    calls: UnitCalls,
    unit: UnitCall,
    current: Boolean,
    open: (AppRoute) -> Unit,
) {
    val lengths = calls.call.minutes
    val who = listOfNotNull(unit.character, unit.role)
    Column(Modifier.pageItem()) {
        ListRow(
            headline = { Text(unit.title) },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            highlighted = current,
            leading = { MarkIcon(R.drawable.ic_call) },
            supporting = if (who.isEmpty()) null else ({ Text(who.factsLine()) }),
            meta =
                if (current &&
                    lengths.isNotEmpty()
                ) {
                    (
                        {
                            val time = taskMinutes(lengths.min().toDouble(), lengths.max().toDouble())
                            Text(time, style = MaterialTheme.typography.bodyMedium)
                        }
                    )
                } else {
                    null
                },
            onClick = { open(AppRoute.Call("practice", calls.goalId.toString(), unit.chapterId.toString())) },
        )
        if (!current) HorizontalDivider()
    }
}

private fun LazyListScope.history(
    state: LoadState<CallHistory>,
    open: (AppRoute) -> Unit,
    retry: () -> Unit,
    more: suspend () -> Boolean,
) {
    val history = state.value
    if (history != null && history.items.isEmpty()) return
    item("past") { SectionHeader(stringResource(R.string.speaking_your_calls), modifier = Modifier.section()) }
    if (history == null) {
        item("loading") { if (state is LoadState.Failed) LoadFailedMessage(onRetry = retry) else PageLoading() }
        return
    }
    items(history.items, key = { it.conversationId }, contentType = { "pastCall" }) { item ->
        PastRow(item, open)
    }
    if (history.nextCursor != null) {
        item("more") {
            val scope = rememberCoroutineScope()
            var loading by remember { mutableStateOf(false) }
            var failed by remember { mutableStateOf(false) }
            OutlinedButton(
                busy = loading,
                onClick = {
                    loading = true
                    scope.launch {
                        failed = !more()
                        loading = false
                    }
                },
            ) { Text(stringResource(if (failed) R.string.load_failed_try_again else R.string.speaking_show_more)) }
        }
    }
}

@Composable
private fun PastRow(
    call: PastCall,
    open: (AppRoute) -> Unit,
) {
    val date =
        call.endedAt
            .toJavaInstant()
            .atZone(ZoneId.systemDefault())
            .toLocalDate()
    Column(Modifier.pageItem()) {
        ListRow(
            headline = { Text(call.title) },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            leading = { MarkIcon(R.drawable.ic_check_circle) },
            supporting = { Text(listOf(call.character, formatDate(date, currentLocale(), DateStyle.DayMonth)).factsLine()) },
            meta = { CallScore(call) },
            onClick = { open(AppRoute.Conversation(call.conversationId.toString())) },
        )
        HorizontalDivider()
    }
}

@Composable
private fun CallScore(call: PastCall) {
    val low = call.bandLow
    val high = call.bandHigh
    val stars = call.stars?.toInt()
    val rated = call.rated
    val atLevel = call.atLevel
    val style = MaterialTheme.typography.bodyMedium
    val locale = currentLocale()

    fun count(value: Long) = formatNumber(value.toDouble(), locale)
    when {
        low != null && high != null -> {
            Text(bandRange(low, high), style = style)
        }

        rated != null && rated > 0 && atLevel != null -> {
            val score = listOf(call.level, stringResource(R.string.conversation_goals_met, count(atLevel), count(rated))).factsLine()
            Text(
                "${call.level} ${count(atLevel)}/${count(rated)}",
                Modifier.clearAndSetSemantics { contentDescription = score },
                style = style,
            )
        }

        stars != null -> {
            if (call.goals > 0) {
                val goals =
                    pluralStringResource(
                        R.plurals.conversation_star_goals_met,
                        call.met.toInt(),
                        call.met.toInt(),
                        count(call.goals),
                    )
                Text(
                    "${count(call.met)}/${count(call.goals)}",
                    Modifier.clearAndSetSemantics { contentDescription = goals },
                    style = style,
                )
            }
            val score = pluralStringResource(R.plurals.conversation_stars, stars, stars)
            Row(Modifier.semantics { contentDescription = score }) {
                repeat(3) { index -> CallStar(index < stars, Modifier.size(16.dp * glyphScale())) }
            }
        }
    }
}

private fun Modifier.pageItem() = widthIn(max = 720.dp).fillMaxWidth()

private fun Modifier.section() = pageItem().padding(top = 24.dp, bottom = 8.dp)

private const val EARLIER_LIMIT = 4
