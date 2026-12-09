package com.zoonk.android.feature.plan

import androidx.annotation.StringRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.DAYS_PER_WEEK
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.planWeekday
import com.zoonk.android.ui.format.varietyName
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.GoalContentCountry
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PlanMockSchedule
import com.zoonk.api.models.PlanSteering
import kotlinx.datetime.toJavaLocalDate

/**
 * Main's "More": an exam's mock exams, the lessons saved and already done and the mind maps, which the drawer lists on wide
 * windows instead, then the exam's page, which the page's menu holds beside the aside.
 */
@Composable
internal fun MoreSection(
    links: PlanLinks,
    savedLessons: Boolean,
    completedLessons: Boolean,
    mindMaps: Boolean,
    exam: Boolean,
    modifier: Modifier = Modifier,
    tests: (@Composable () -> Unit)? = null,
) {
    val showsExam = exam && links.hasExam
    if (tests == null && !savedLessons && !completedLessons && !mindMaps && !showsExam) return

    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.plan_more))
        val rows =
            buildList<@Composable () -> Unit> {
                tests?.let(::add)
                if (showsExam) add { LinkRow(R.drawable.ic_timer, stringResource(R.string.plan_mock_exams), links::mocks) }
                if (savedLessons) {
                    add {
                        LinkRow(
                            R.drawable.ic_bookmark,
                            stringResource(R.string.navigation_saved_lessons),
                            links::savedLessons,
                        )
                    }
                }
                if (completedLessons) {
                    add { LinkRow(R.drawable.ic_history, stringResource(R.string.navigation_completed_lessons), links::completedLessons) }
                }
                if (mindMaps) add { LinkRow(R.drawable.ic_lan, stringResource(R.string.plan_mind_maps), links::mindMaps) }
                if (showsExam) add { LinkRow(R.drawable.ic_school, stringResource(R.string.plan_about_exam), links::exam) }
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
