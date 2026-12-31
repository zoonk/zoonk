package com.zoonk.android.feature.home

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.TrackShown
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.PlaceIcon
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.api.models.Practice
import kotlinx.coroutines.launch

@Composable
internal fun PracticeScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val summary by app.learnerSummary.summary.collectShown()
    val switching by app.goalSwitch.pending.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    TabRootScaffold { padding ->
        LearnPage(padding) {
            LearnPageHeader(stringResource(R.string.navigation_practice))
            val learner = summary.value
            when {
                summary is LoadState.Failed -> {
                    LoadFailedMessage(onRetry = { scope.launch { app.learnerSummary.summary.refresh() } })
                }

                learner == null || (switching != null && switching != learner.activeGoalId) -> {
                    PageLoading()
                }

                else -> {
                    key(learner.activeGoalId) {
                        PracticeRows(app.home.practice[learner.activeGoalId], navigator::open)
                    }
                }
            }
        }
    }
}

@Composable
internal fun PracticeRows(
    resource: Resource<Practice>,
    navigate: (AppRoute) -> Unit,
) {
    val read by resource.collectShown()
    val scope = rememberCoroutineScope()
    val practice = read.value
    if (practice == null) {
        if (read is LoadState.Failed) {
            LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } })
        } else {
            PageLoading()
        }
        return
    }
    TrackShown(AnalyticsEvent.PracticeViewed)
    Column {
        PracticeRow(PlaceIcon.Mistakes.icon, stringResource(R.string.learn_mistakes_notebook), practice.mistakes.count) {
            navigate(AppRoute.Mistakes)
        }
        practice.mock?.let {
            HorizontalDivider()
            PracticeRow(
                R.drawable.ic_timer,
                stringResource(R.string.navigation_mock_exam),
                detail = formatMinutes(it.minutes.toInt(), currentLocale()),
            ) {
                navigate(AppRoute.MockChooser)
            }
        }
        if (practice.exam == true) {
            HorizontalDivider()
            PracticeRow(PlaceIcon.Exam.icon, stringResource(R.string.navigation_exam)) { navigate(AppRoute.Exam()) }
        }
        practice.calls?.let {
            HorizontalDivider()
            PracticeRow(R.drawable.ic_mic, stringResource(R.string.navigation_speaking), it.count) { navigate(AppRoute.Speaking()) }
        }
        practice.lessons?.let {
            HorizontalDivider()
            PracticeRow(PlaceIcon.Lessons.icon, stringResource(R.string.navigation_lessons), it.count) { navigate(AppRoute.Lessons()) }
        }
        HorizontalDivider()
        PracticeRow(PlaceIcon.MindMaps.icon, stringResource(R.string.navigation_mind_maps), practice.mindMaps.count) {
            navigate(AppRoute.MindMaps())
        }
    }
}

@Composable
private fun PracticeRow(
    @DrawableRes icon: Int,
    title: String,
    count: Long? = null,
    detail: String? = null,
    onClick: () -> Unit,
) {
    ListRow(
        headline = { WholeWordsText(title, MaterialTheme.typography.titleSmall) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        onClick = onClick,
        leading = { PlaceMark(icon) },
        meta = (detail ?: count?.takeIf { it > 0 }?.let { formatNumber(it.toDouble(), currentLocale()) })?.let { { Text(it) } },
    )
}
