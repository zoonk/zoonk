package com.zoonk.android.feature.home

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.TrackShown
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.completedlessons.CompletedLessonsQuery
import com.zoonk.android.feature.mock.MockStore
import com.zoonk.android.feature.speaking.SpeakingPracticeRow
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.PlaceIcon
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.MockOption
import com.zoonk.api.models.MockOptions
import java.util.UUID

@Composable
internal fun PracticeScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val summary by app.learnerSummary.summary.collectShown()
    TrackShown(AnalyticsEvent.PracticeViewed)
    TabRootScaffold { padding ->
        LearnPage(padding) {
            LearnPageHeader(stringResource(R.string.navigation_practice))
            val learner = summary.value ?: return@LearnPage
            val goal = learner.goals.firstOrNull { it.id == learner.activeGoalId }
            val active = goal?.takeIf { it.status == LearnerSummaryGoal.Status.ACTIVE }
            val places = learner.places
            val mock = app.mocks.practiceMocks(active?.id?.takeIf { places.exam })
            val mistakes =
                goal?.let {
                    app.home.mistakes[it.id]
                        .collectShown()
                        .value.value
                        ?.total
                }
            val lessons =
                if (places.lessons) {
                    app.completedLessons.lessons[
                        CompletedLessonsQuery(
                            goal?.id,
                        ),
                    ].collectShown()
                        .value.value
                } else {
                    null
                }
            val maps =
                goal?.takeIf { places.mindMaps }?.let {
                    app.mindMaps.list[it.id]
                        .collectShown()
                        .value.value
                }
            LearnPracticeRows(
                places.mistakes || goal != null,
                mock,
                active != null && places.speaking,
                places.lessons,
                navigator::open,
                mindMaps = places.mindMaps,
                mistakeCount = mistakes,
                lessonCount =
                    lessons?.filter?.total ?: lessons
                        ?.takeIf { !it.pagination.hasMore }
                        ?.data
                        ?.size
                        ?.toLong(),
                mapCount =
                    maps?.let {
                        it.chapters.count { chapter -> chapter.image != null }.toLong() +
                            it.lessonGroups.sumOf { group -> group.count }
                    },
                shelf = true,
            )
        }
    }
}

@Composable
internal fun MockStore.practiceMocks(goalId: UUID?): MockOptions? = goalId?.let { options[it].collectShown().value.value }

/** A false [mistakes] leaves the notebook out: without a goal it has nothing to show until a mistake is in it. */
@Composable
fun LearnPracticeRows(
    mistakes: Boolean,
    mocks: MockOptions?,
    speaking: Boolean,
    lessons: Boolean,
    navigate: (AppRoute) -> Unit,
    mindMaps: Boolean = false,
    mistakeCount: Long? = null,
    lessonCount: Long? = null,
    mapCount: Long? = null,
    shelf: Boolean = false,
) {
    val mock = mocks?.takeIf { it.running != null || it.options.isNotEmpty() }

    val rows =
        buildList<@Composable () -> Unit> {
            if (mistakes) add { MistakesRow(navigate, mistakeCount) }
            mock?.let { add { MockRow(it, navigate) } }
            if (speaking) add { SpeakingRow(navigate) }

            if (lessons) {
                add {
                    PracticeRow(PlaceIcon.Lessons.icon, stringResource(R.string.navigation_lessons), lessonCount) {
                        navigate(AppRoute.Lessons())
                    }
                }
            }
            if (mindMaps) {
                add {
                    PracticeRow(
                        PlaceIcon.MindMaps.icon,
                        stringResource(R.string.navigation_mind_maps),
                        mapCount,
                    ) { navigate(AppRoute.MindMaps()) }
                }
            }
        }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (!shelf) SectionHeader(stringResource(R.string.learn_practice_anytime))
        Column {
            rows.forEachIndexed { index, row ->
                if (index > 0) HorizontalDivider()
                row()
            }
        }
    }
}

@Composable
private fun MockRow(
    mocks: MockOptions,
    navigate: (AppRoute) -> Unit,
) {
    val running = mocks.running

    if (running != null) {
        PracticeRow(R.drawable.ic_timer, stringResource(R.string.learn_continue_mock)) { navigate(AppRoute.Mock(running.id.toString())) }
        return
    }

    PracticeRow(
        R.drawable.ic_timer,
        stringResource(R.string.navigation_mock_exam),
        detail =
            mocks.options
                .firstOrNull {
                    it.kind ==
                        MockOption.Kind.FULL
                }?.let { formatMinutes(it.minutes.toInt(), currentLocale()) },
    ) { navigate(AppRoute.MockChooser) }
}

@Composable
private fun SpeakingRow(navigate: (AppRoute) -> Unit) {
    SpeakingPracticeRow(onOpen = { navigate(AppRoute.Speaking()) }, modifier = Modifier.bleed(LIST_ITEM_INSET))
}

@Composable
private fun MistakesRow(
    navigate: (AppRoute) -> Unit,
    count: Long?,
) {
    PracticeRow(
        icon = PlaceIcon.Mistakes.icon,
        title = stringResource(R.string.learn_mistakes_notebook),
        count = count,
    ) { navigate(AppRoute.Mistakes) }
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
        headline = { Text(title) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        onClick = onClick,
        leading = { PlaceMark(icon) },
        meta = (detail ?: count?.let { formatNumber(it.toDouble(), currentLocale()) })?.let { { Text(it) } },
    )
}
