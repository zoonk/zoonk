package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.session.ExtraTimeButton
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.KindDot
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.isMediumLayout
import com.zoonk.api.models.StudySession
import com.zoonk.api.models.StudySessionCatchUpLater
import kotlinx.datetime.toJavaLocalDate

/**
 * Under the day: more time once it's done, catching up on what's behind, and, on a day with nothing new, the
 * week's items still ahead and practice with the buddy.
 */
@Composable
internal fun TodayMore(
    model: TodayDayModel,
    viewModel: TodayViewModel,
    actions: TodayActionHandlers,
    buddyName: String,
    modifier: Modifier = Modifier,
) {
    if (model.pastDate != null || model.keepLearning) return

    when (model.state) {
        StudySession.State.AHEAD -> {
            Column(modifier) {
                WeeklyRows(model, actions)
                LinkRow(
                    text = stringResource(R.string.today_practice_with_buddy, buddyName),
                    leading = { MarkIcon(R.drawable.ic_chat_bubble, size = 16.dp) },
                ) { actions.navigate(AppRoute.Buddy()) }
            }
        }

        StudySession.State.DONE, StudySession.State.UNDERWAY -> {
            val offersTime = model.state == StudySession.State.DONE && model.day.nextPosition == null && model.day.extraTime.available
            val catchUp =
                model.day.catchUp
                    ?.later
                    ?.takeIf { it.offered && it.lessons > 0 && !model.welcomesBack }
            if (!offersTime && catchUp == null) return

            Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (offersTime) MoreTime(model, viewModel, actions)
                if (catchUp != null) CatchUpLater(catchUp, model, viewModel)
            }
        }

        StudySession.State.REST, StudySession.State.PREPARE, StudySession.State.WAITING, StudySession.State.UNKNOWN_DEFAULT_OPEN_API -> {}
    }
}

@Composable
private fun MoreTime(
    model: TodayDayModel,
    viewModel: TodayViewModel,
    actions: TodayActionHandlers,
) {
    val extraTime = model.day.extraTime
    val medium = isMediumLayout()
    ExtraTimeButton(
        extra = extraTime,
        onClick = actions.keepLearning,
        busy = viewModel.pending == TodayTap.KeepLearning,
        enabled = viewModel.pending == null,
        failed = viewModel.failed == TodayTap.KeepLearning,
        modifier = if (medium) Modifier else Modifier.fillMaxWidth(),
        size = if (medium) ButtonSize.Small else ButtonSize.Medium,
        label =
            if (model.today.studiedToday) {
                null
            } else {
                stringResource(R.string.today_practice_minutes, formatNumber(extraTime.minutes.toDouble(), currentLocale()))
            },
    )
}

/**
 * Lessons left from earlier days, offered only while they take about one more day's time, so nobody is
 * offered "+11 hr 52 min", and never before a learner back from days away has started.
 */
@Composable
private fun CatchUpLater(
    later: StudySessionCatchUpLater,
    model: TodayDayModel,
    viewModel: TodayViewModel,
) {
    val lessons = later.lessons.toInt()

    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(pluralStringResource(R.plurals.today_earlier_lessons, lessons, lessons), style = MaterialTheme.typography.bodyMedium)
            DayMinutes(later.minutes)
        }
        OutlinedButton(
            busy = viewModel.isCatchingUp,
            onClick = { viewModel.catchUp(model.read) },
            size = ButtonSize.Small,
            leadingIcon = { ButtonIcon(R.drawable.ic_playlist_add) },
        ) {
            Text(stringResource(R.string.today_add_to_today))
        }
    }
    if (viewModel.catchUpFailed) Failure(stringResource(R.string.today_save_failed))
}

/** The week's Trickster, conversation or mock still ahead, from today on, each opening it. */
@Composable
private fun WeeklyRows(
    model: TodayDayModel,
    actions: TodayActionHandlers,
) {
    val locale = currentLocale()
    model.today.weeklyActivities.orEmpty().forEach { weekly ->
        val date = weekly.date?.takeIf { it >= model.day.localDate } ?: return@forEach
        val planItemId = weekly.planItemId ?: return@forEach
        val javaDate = date.toJavaLocalDate()
        val weekday = formatDate(javaDate, locale, DateStyle.Weekday, javaDate).replaceFirstChar { it.titlecase(locale) }

        LinkRow(
            text = stringResource(R.string.today_weekly_on, weeklyName(weekly), weekday),
            leading = { KindDot(weekly.kind) },
        ) { actions.navigate(AppRoute.Challenge(planItemId.toString(), model.day.sessionId?.toString())) }
        HorizontalDivider()
    }
}

@Composable
private fun LinkRow(
    text: String,
    leading: @Composable () -> Unit,
    onClick: () -> Unit,
) {
    ListRow(
        headline = { Text(text) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        onClick = onClick,
        leading = leading,
    )
}

@Composable
private fun Failure(text: String) {
    Text(
        text = text,
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}
