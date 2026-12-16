package com.zoonk.android.feature.lessons

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.completedlessons.CompletedLessons
import com.zoonk.android.feature.savedlessons.SavedLessons
import com.zoonk.android.feature.savedlessons.rememberLessonSaves
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.CountTab
import com.zoonk.android.ui.components.CountTabs
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.scaffold.PageScaffold
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

fun EntryProviderScope<NavKey>.lessonsEntries(
    app: AppContainer,
    navigator: AppNavigator,
) {
    entry<AppRoute.Lessons> { LessonsScreen(app, navigator, it.saved) }
}

/** Main's Your lessons: what the learner finished and what they saved, a tab each. */
@Composable
fun LessonsScreen(
    app: AppContainer,
    navigator: AppNavigator,
    opensOnSaved: Boolean,
) {
    val summary by app.learnerSummary.summary.collectShown()
    val read = summary.value
    val scope = rememberCoroutineScope()
    val title = stringResource(R.string.navigation_lessons)

    PageScaffold(
        onBack = { navigator.back() },
        title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when {
                read != null -> {
                    key(read.identity.userId, read.activeGoalId) {
                        // `finishedOn` is the goal's local day, and the summary is read again at its midnight.
                        val today = LocalDate.now(read.timeZone?.let(ZoneId::of) ?: ZoneId.systemDefault())
                        Lessons(read.activeGoalId, today, opensOnSaved, app, navigator)
                    }
                }

                summary is LoadState.Failed -> {
                    LoadFailedMessage(onRetry = { scope.launch { app.learnerSummary.summary.refresh() } })
                }

                else -> {
                    PageLoading()
                }
            }
        }
    }
}

/** One visit of saves for both tabs, so a lesson saved or removed on one shows as it is on the other. */
@Composable
private fun Lessons(
    goalId: UUID?,
    today: LocalDate,
    opensOnSaved: Boolean,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val onOpen = { id: UUID -> navigator.open(AppRoute.Lesson(id.toString())) }
    val onContinue = { navigator.showRoot(AppTab.Today) }
    val listState = rememberLazyListState()
    if (goalId == null) {
        val header = @Composable { PageTitleRow(stringResource(R.string.navigation_lessons)) }
        CompletedLessons(null, today, app.completedLessons, null, listState, header, onContinue, onOpen)
        return
    }

    var saved by rememberSaveable { mutableStateOf(opensOnSaved) }
    val saves = rememberLessonSaves(app.savedLessons, goalId, app.snackbars)
    val header = @Composable { LessonsHeader(saved) { saved = it } }

    if (saved) {
        SavedLessons(goalId, app.savedLessons, app.completedLessons, saves, header, onOpen)
    } else {
        CompletedLessons(goalId, today, app.completedLessons, saves, listState, header, onContinue, onOpen)
    }
}

/** The page's title and its two tabs, first in either tab's list. */
@Composable
internal fun LessonsHeader(
    saved: Boolean,
    onPick: (Boolean) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        PageTitleRow(stringResource(R.string.navigation_lessons))
        CountTabs(
            tabs =
                listOf(
                    CountTab(stringResource(R.string.lessons_tab_completed)),
                    CountTab(stringResource(R.string.lessons_tab_saved)),
                ),
            selected = if (saved) 1 else 0,
            onPick = { onPick(it == 1) },
        )
    }
}
