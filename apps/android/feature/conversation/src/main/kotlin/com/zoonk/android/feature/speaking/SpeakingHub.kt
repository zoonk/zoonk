package com.zoonk.android.feature.speaking

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.conversation.offeredLimit
import com.zoonk.android.feature.session.Cover
import com.zoonk.android.feature.session.CoverAction
import com.zoonk.android.feature.session.CoverShelf
import com.zoonk.android.feature.session.HeldCover
import com.zoonk.android.feature.session.LearnCover
import com.zoonk.android.feature.session.startLabel
import com.zoonk.android.feature.session.unitCallName
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.PlaceIcon
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dividedRows
import com.zoonk.android.ui.components.gateSentence
import com.zoonk.android.ui.components.limitLifted
import com.zoonk.android.ui.components.limitWords
import com.zoonk.android.ui.components.needsAccount
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.PAGE_GAP
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.api.models.UnitCall
import com.zoonk.api.models.UnitCalls
import kotlinx.coroutines.launch
import java.util.UUID

@Composable
internal fun SpeakingScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    SpeakingGoal(app, navigator) { goal ->
        val scope = rememberCoroutineScope()
        val units = app.speaking.units[goal]
        val state by units.collectShown()
        ResourceScaffold(
            state = state,
            onBack = { navigator.back() },
            onRetry = { scope.launch { units.refresh() } },
            onGoHome = { navigator.showRoot(AppTab.Learn) },
        ) { calls -> SpeakingHub(calls, open = navigator::open, back = { navigator.back() }) }
    }
}

/** The goal whose calls Speaking and the pages it opens show. A goal without calls has its exam page, or Learn, instead. */
@Composable
internal fun SpeakingGoal(
    app: AppContainer,
    navigator: AppNavigator,
    content: @Composable (UUID) -> Unit,
) {
    val summary by app.learnerSummary.summary.collectShown()
    if (summary is LoadState.Failed) {
        val scope = rememberCoroutineScope()
        PageScaffold(onBack = { navigator.back() }) { padding ->
            LoadFailedMessage(onRetry = { scope.launch { app.learnerSummary.summary.refresh() } }, modifier = Modifier.padding(padding))
        }
        return
    }
    val goal = summary.value?.activeGoalId
    if (goal == null || summary.value?.places?.speaking != true) {
        LaunchedEffect(summary.value) {
            if (summary.value != null) {
                navigator.showRoot(AppTab.Learn)
                if (summary.value?.places?.exam == true) navigator.open(AppRoute.Exam())
            }
        }
        PageLoading()
        return
    }
    key(goal) { content(goal) }
}

@Composable
internal fun SpeakingHub(
    calls: UnitCalls,
    open: (AppRoute) -> Unit,
    back: () -> Unit,
) {
    val offered = calls.call.offeredLimit()
    val limit = offered.takeUnless { limitLifted(it) }
    PageScaffold(
        onBack = back,
        title = { Text(stringResource(R.string.navigation_speaking), maxLines = 1, overflow = TextOverflow.Ellipsis) },
    ) { padding ->
        BeforeFold(Modifier.padding(padding)) { beforeFold ->
            Column(
                beforeFold.fillMaxSize().verticalScroll(rememberScrollState()).padding(pagePadding()),
                verticalArrangement = Arrangement.spacedBy(PAGE_GAP),
            ) {
                PageTitleRow(stringResource(R.string.navigation_speaking))
                CoverShelf(emptyList()) { CallCover(calls, limit, open) }
                SpeakingRows(calls, canCall = !calls.call.paused && limit == null, open)
            }
        }
    }
}

@Composable
private fun CallCover(
    calls: UnitCalls,
    limit: Limit.Reached?,
    open: (AppRoute) -> Unit,
) {
    val goal = calls.goalId.toString()
    val current = calls.current
    val cover = callCover(current)
    when {
        calls.call.paused -> {
            LearnCover(
                cover.copy(title = stringResource(R.string.conversation_paused_title), line = stringResource(R.string.conversation_paused)),
                action = null,
            )
        }

        limit != null -> {
            val line = if (limit.needsAccount) cover.line else gateSentence(limitWords(limit, LimitSubject.Calls))
            HeldCover(cover.copy(line = line), limit, open)
        }

        else -> {
            val call =
                if (current == null) AppRoute.Call("personal", goal) else AppRoute.Call("practice", goal, current.chapterId.toString())
            LearnCover(cover, CoverAction(cover.startLabel(), { open(call) }))
        }
    }
}

@Composable
private fun callCover(unit: UnitCall?): Cover =
    if (unit == null) {
        Cover(stringResource(R.string.speaking_topic_title), line = "", LearnKind.Conversation)
    } else {
        Cover(
            title = unit.character?.let { unitCallName(it, scenarioTitle = null).title } ?: unit.title,
            line = unit.situation ?: stringResource(R.string.conversation_about_unit),
            kind = LearnKind.Conversation,
        )
    }

private class SpeakingRow(
    @param:DrawableRes val icon: Int,
    val title: String,
    val route: AppRoute,
    val count: Long? = null,
)

@Composable
private fun SpeakingRows(
    calls: UnitCalls,
    canCall: Boolean,
    open: (AppRoute) -> Unit,
) {
    val goal = calls.goalId.toString()
    val rows =
        listOfNotNull(
            SpeakingRow(R.drawable.ic_edit, stringResource(R.string.speaking_another_topic), AppRoute.Call("personal", goal))
                .takeIf { canCall && calls.current != null },
            SpeakingRow(PlaceIcon.Exam.icon, stringResource(R.string.speaking_exam), AppRoute.SpeakingExam).takeIf { calls.hasPaper },
            calls.mock
                ?.takeIf { canCall }
                ?.let { SpeakingRow(PlaceIcon.MockExam.icon, speakingMockTitle(it), AppRoute.Call("speakingMock", goal)) },
            SpeakingRow(PlaceIcon.Lessons.icon, stringResource(R.string.speaking_your_calls), AppRoute.YourCalls, calls.finished)
                .takeIf { calls.finished > 0 },
        )
    if (rows.isEmpty()) return
    Column(Modifier.bleed(LIST_ITEM_INSET).dividedRows()) {
        rows.forEachIndexed { index, row ->
            if (index > 0) ListDivider()
            ListRow(
                headline = { Text(row.title) },
                onClick = { open(row.route) },
                leading = { MarkIcon(row.icon) },
                meta = row.count?.let { { Text(formatNumber(it.toDouble(), currentLocale())) } },
            )
        }
    }
}
