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
import com.zoonk.api.models.SituationWorld

/**
 * Main's "More": an exam's mock exams, the lessons done and saved and the mind maps, then the exam's page.
 * The drawer lists them instead where it is shown.
 */
@Composable
internal fun MoreSection(
    open: (AppRoute) -> Unit,
    lessons: Boolean,
    mindMaps: Boolean,
    exam: Boolean,
    modifier: Modifier = Modifier,
    worlds: List<SituationWorld> = emptyList(),
    tests: (@Composable () -> Unit)? = null,
) {
    if (tests == null && !lessons && !mindMaps && !exam && worlds.isEmpty()) return

    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (exam || lessons || mindMaps || worlds.isNotEmpty()) SectionHeader(stringResource(R.string.plan_more))
        val rows =
            buildList<@Composable () -> Unit> {
                tests?.let(::add)
                worlds.forEach { world -> add { WorldRow(world, open) } }
                if (exam) add { LinkRow(R.drawable.ic_timer, stringResource(R.string.navigation_mock_exam)) { open(AppRoute.MockChooser) } }
                if (lessons) {
                    add {
                        LinkRow(
                            R.drawable.ic_history,
                            stringResource(R.string.navigation_lessons),
                        ) { open(AppRoute.Lessons()) }
                    }
                }
                if (mindMaps) add { LinkRow(R.drawable.ic_lan, stringResource(R.string.plan_mind_maps)) { open(AppRoute.MindMaps()) } }
                if (exam) add { LinkRow(R.drawable.ic_school, stringResource(R.string.navigation_exam)) { open(AppRoute.Exam()) } }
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
