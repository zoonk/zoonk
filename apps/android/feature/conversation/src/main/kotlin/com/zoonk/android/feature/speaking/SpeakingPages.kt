package com.zoonk.android.feature.speaking

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.conversation.bandRange
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.DETAIL_PAGE_WIDTH
import com.zoonk.android.ui.scaffold.PAGE_GAP
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.api.models.CallHistory
import com.zoonk.api.models.PastCall
import com.zoonk.api.models.SpeakingPaper
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import java.time.ZoneId
import java.util.UUID
import kotlin.time.toJavaInstant

@Composable
internal fun SpeakingExamScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    SpeakingGoal(app, navigator) { goal ->
        FromSpeaking(app.speaking.papers[goal], navigator) { SpeakingExam(it, goal, navigator::open, back = { navigator.back() }) }
    }
}

@Composable
internal fun YourCallsScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    SpeakingGoal(app, navigator) { goal ->
        FromSpeaking(app.speaking.history[goal], navigator) { history ->
            YourCalls(history, navigator::open, back = { navigator.back() }, more = { app.speaking.more(goal) })
        }
    }
}

/** What Speaking has a row for only once there's something in it, so a link that finds nothing leads to Speaking, as on main. */
@Composable
private fun <T : Any> FromSpeaking(
    resource: Resource<T>,
    navigator: AppNavigator,
    content: @Composable (T) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val state by resource.collectShown()
    LaunchedEffect(resource) {
        resource.freshState.first { it is LoadState.Loaded }
        if (resource.state.value == LoadState.Empty) {
            navigator.back()
            navigator.open(AppRoute.Speaking)
        }
    }
    ResourceScaffold(
        state = if (state == LoadState.Empty) LoadState.Loading else state,
        onBack = { navigator.back() },
        onRetry = { scope.launch { resource.refresh() } },
        onGoHome = { navigator.showRoot(AppTab.Learn) },
        content = content,
    )
}

@Composable
internal fun SpeakingExam(
    paper: SpeakingPaper,
    goal: UUID,
    open: (AppRoute) -> Unit,
    back: () -> Unit,
) {
    val context = LocalContext.current
    PageScaffold(onBack = back, title = { BarTitle(stringResource(R.string.speaking_exam)) }) { padding ->
        BeforeFold(Modifier.padding(padding)) { beforeFold ->
            Column(
                beforeFold
                    .widthIn(max = DETAIL_PAGE_WIDTH)
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(pagePadding()),
                verticalArrangement = Arrangement.spacedBy(PAGE_GAP),
            ) {
                PageTitleRow(stringResource(R.string.speaking_exam))
                SpeakingPaperSection(paper, goal, open, openWeb = { openWebPage(context, it) }, title = paper.title)
            }
        }
    }
}

@Composable
internal fun YourCalls(
    history: CallHistory,
    open: (AppRoute) -> Unit,
    back: () -> Unit,
    more: suspend () -> Boolean,
) {
    PageScaffold(onBack = back, title = { BarTitle(stringResource(R.string.speaking_your_calls)) }) { padding ->
        BeforeFold(Modifier.padding(padding)) { beforeFold ->
            LazyColumn(beforeFold.widthIn(max = DETAIL_PAGE_WIDTH).fillMaxSize(), contentPadding = pagePadding()) {
                item("title", contentType = "title") {
                    PageTitleRow(stringResource(R.string.speaking_your_calls), Modifier.padding(bottom = PAGE_GAP))
                }
                itemsIndexed(history.items, key = { _, call -> call.conversationId }, contentType = { _, _ -> "call" }) { index, call ->
                    if (index > 0) HorizontalDivider()
                    PastRow(call, open)
                }
                if (history.nextCursor != null) {
                    item("more", contentType = "more") { MoreCalls(more) }
                }
            }
        }
    }
}

@Composable
private fun BarTitle(text: String) {
    Text(text, maxLines = 1, overflow = TextOverflow.Ellipsis)
}

@Composable
private fun MoreCalls(more: suspend () -> Boolean) {
    val scope = rememberCoroutineScope()
    var loading by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }
    Box(Modifier.padding(top = 16.dp)) {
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
    ListRow(
        headline = { Text(call.title) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        leading = { MarkIcon(R.drawable.ic_check_circle) },
        supporting = { Text(listOf(call.character, formatDate(date, currentLocale())).factsLine()) },
        meta = { CallScore(call) },
        onClick = { open(AppRoute.Conversation(call.conversationId.toString())) },
    )
}

@Composable
private fun CallScore(call: PastCall) {
    val low = call.bandLow
    val high = call.bandHigh
    val rated = call.rated
    val atLevel = call.atLevel
    val locale = currentLocale()

    fun count(value: Long) = formatNumber(value.toDouble(), locale)
    when {
        low != null && high != null -> {
            Text(bandRange(low, high))
        }

        rated != null && rated > 0 && atLevel != null -> {
            val score = listOf(call.level, stringResource(R.string.conversation_goals_met, count(atLevel), count(rated))).factsLine()
            Text(
                "${call.level} ${count(atLevel)}/${count(rated)}",
                Modifier.clearAndSetSemantics { contentDescription = score },
            )
        }
    }
}
