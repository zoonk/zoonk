package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PlanSteering

/**
 * Main's "More": an exam's mock exams, the lessons saved and already done and the mind maps, which the drawer lists on wide
 * windows instead, then the exam's page, which the page's menu holds beside the aside.
 */
@Composable
internal fun MoreSection(
    open: (AppRoute) -> Unit,
    savedLessons: Boolean,
    completedLessons: Boolean,
    mindMaps: Boolean,
    exam: Boolean,
    modifier: Modifier = Modifier,
    tests: (@Composable () -> Unit)? = null,
) {
    if (tests == null && !savedLessons && !completedLessons && !mindMaps && !exam) return

    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.plan_more))
        val rows =
            buildList<@Composable () -> Unit> {
                tests?.let(::add)
                if (exam) add { LinkRow(R.drawable.ic_timer, stringResource(R.string.plan_mock_exams)) { open(AppRoute.MockChooser) } }
                if (savedLessons) {
                    add {
                        LinkRow(R.drawable.ic_bookmark, stringResource(R.string.navigation_saved_lessons)) { open(AppRoute.SavedLessons) }
                    }
                }
                if (completedLessons) {
                    add {
                        LinkRow(
                            R.drawable.ic_history,
                            stringResource(R.string.navigation_completed_lessons),
                        ) { open(AppRoute.CompletedLessons) }
                    }
                }
                if (mindMaps) add { LinkRow(R.drawable.ic_lan, stringResource(R.string.plan_mind_maps)) { open(AppRoute.MindMaps()) } }
                if (exam) add { LinkRow(R.drawable.ic_school, stringResource(R.string.plan_about_exam)) { open(AppRoute.Exam()) } }
            }
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            rows.forEachIndexed { index, row ->
                if (index > 0) ListDivider()
                row()
            }
        }
    }
}

@Composable
private fun LinkRow(
    icon: Int,
    text: String,
    onClick: () -> Unit,
) {
    ListRow(
        headline = { Text(text) },
        onClick = onClick,
        leading = { MarkIcon(icon) },
    )
}

enum class PlanSection { Language, Country, Date, Time, Days, Choices, Practice, Audience }

@Composable
internal fun activityName(activity: PlanSteering.SkippedActivities): String {
    return stringResource(
        when (activity) {
            PlanSteering.SkippedActivities.UNKNOWN_DEFAULT_OPEN_API -> return ""
            PlanSteering.SkippedActivities.VOCABULARY -> R.string.plan_activity_vocabulary
            PlanSteering.SkippedActivities.LISTENING -> R.string.plan_activity_listening
            PlanSteering.SkippedActivities.WRITING -> R.string.plan_activity_writing
            PlanSteering.SkippedActivities.SPEAKING -> R.string.plan_activity_speaking
        },
    )
}
