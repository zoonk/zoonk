package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.components.GoalRing
import com.zoonk.android.ui.components.GoalRingTrack
import com.zoonk.android.ui.components.KindDot
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.WeekDayCell
import com.zoonk.android.ui.components.WeekDaysRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.WeekdayNames
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.api.models.StudyWeekDay
import com.zoonk.api.models.TodayGoal
import com.zoonk.api.models.WeeklyActivityCard
import kotlinx.datetime.LocalDate
import kotlinx.datetime.toJavaLocalDate

private typealias WeekDay = StudyWeekDay

/**
 * Main's `TodayWeekSheet`, behind Today's standing row: the week as rings, each day's details a tap away, then the
 * time a day, the week's Trickster, conversation or mock, and the week's summary.
 */
@Composable
internal fun TodayWeekSheet(
    model: TodayDayModel,
    weekDate: LocalDate,
    onOpen: (AppRoute) -> Unit,
) {
    val days = model.day.week.days
    val weeklies = model.today.weeklyActivities.orEmpty()
    val exam = model.today.goal.kind == TodayGoal.Kind.EXAM
    val locale = currentLocale()
    val names = weekdayNames(locale)

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        WeekDaysRow {
            days.forEach { day ->
                DayCell(day, weekDate, weeklies.firstOrNull { it.date == day.date }, names, exam)
            }
        }
        if (days.any { it.isMissed(weekDate) }) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                GoalRing(share = 0f, track = GoalRingTrack.Missed, size = 14.dp)
                Text(
                    stringResource(R.string.today_week_not_studied).replaceFirstChar { it.titlecase(locale) },
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
    }

    val perDay = model.day.minutes.dailyGoal
    val inWeek = weeklies.filter { weekly -> days.any { it.date == weekly.date } }
    Column {
        ListRow(
            headline = { Text(stringResource(R.string.today_time_a_day)) },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            onClick = { onOpen(AppRoute.Plan(focus = "time")) },
            leading = { SheetIcon(R.drawable.ic_schedule) },
            meta = if (perDay > 0) ({ DayMinutes(perDay) }) else null,
        )
        inWeek.forEach { weekly ->
            HorizontalDivider()
            WeeklyRow(weekly, onOpen)
        }
        HorizontalDivider()
        ListRow(
            headline = { Text(stringResource(R.string.today_weekly_summary)) },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            onClick = { onOpen(AppRoute.Logbook) },
            leading = { SheetIcon(R.drawable.ic_event_note) },
        )
    }
}

@Composable
private fun SheetIcon(icon: Int) {
    Icon(painterResource(icon), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
private fun DayCell(
    day: WeekDay,
    weekDate: LocalDate,
    weekly: WeeklyActivityCard?,
    names: WeekdayNames,
    exam: Boolean,
) {
    val dayOfWeek = day.date.toJavaLocalDate().dayOfWeek
    val weekday = names.full.getValue(dayOfWeek)
    val status = weekDayStatus(day, weekDate, exam)
    val description =
        when {
            weekly == null -> stringResource(R.string.today_week_day, weekday, status)
            day.date > weekDate -> stringResource(R.string.today_week_day, weekday, weeklyDayName(weekly))
            else -> stringResource(R.string.today_week_challenge_day, weekday, weeklyDayName(weekly), status)
        }

    TodayPopover(
        title = weekday,
        facts = dayTime(day),
        note = dayNote(day, weekDate, status),
        footer = { if (weekly != null) WeeklyLine(weekly) },
    ) { open ->
        WeekDayCell(
            letter = names.narrow.getValue(dayOfWeek),
            today = day.isToday,
            modifier =
                Modifier
                    .clip(MaterialTheme.shapes.small)
                    .then(open)
                    .clearAndSetSemantics { contentDescription = description },
        ) {
            WeekDayRing(day, weekDate) {
                if (weekly != null && day.share == 0f) WeeklyMark(weekly)
            }
        }
    }
}

/** The day's time studied against its plan, or its plan while nothing is studied. */
@Composable
private fun dayTime(day: WeekDay): String? {
    val locale = currentLocale()

    return when {
        day.minutes > 0 && day.goalMinutes > 0 -> {
            stringResource(
                R.string.today_week_day_studied_of,
                formatMinutes(day.minutes.toInt(), locale),
                formatMinutes(day.goalMinutes, locale),
            )
        }

        day.minutes > 0 -> {
            stringResource(R.string.today_time_studied, formatMinutes(day.minutes.toInt(), locale))
        }

        day.goalMinutes > 0 -> {
            stringResource(R.string.today_week_day_planned, formatMinutes(day.goalMinutes, locale))
        }

        else -> {
            null
        }
    }
}

/** The day's status, only where its time doesn't already say it. */
@Composable
private fun dayNote(
    day: WeekDay,
    weekDate: LocalDate,
    status: String,
): String? {
    val locale = currentLocale()
    val saidByTime =
        !day.hitGoal &&
            (day.minutes > 0 || (day.goalMinutes > 0 && day.kind == StudyWeekDay.Kind.STUDY && !day.isMissed(weekDate)))

    return if (saidByTime) null else status.replaceFirstChar { it.titlecase(locale) }
}

@Composable
private fun WeeklyLine(weekly: WeeklyActivityCard) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        WeeklyMark(weekly)
        val locale = currentLocale()
        Text(weeklyDayName(weekly).replaceFirstChar { it.titlecase(locale) })
    }
}

/** A mock the learner's plan doesn't include leaves its day to a full review of every topic. */
private val WeeklyActivityCard.isFullReview get() =
    activity == WeeklyActivityCard.Activity.MOCK_EXAM && access == WeeklyActivityCard.Access.PLUS_REQUIRED

internal val WeeklyActivityCard.kind: LearnKind
    get() =
        when {
            isFullReview -> LearnKind.Review
            activity == WeeklyActivityCard.Activity.MOCK_EXAM -> LearnKind.Mock
            activity == WeeklyActivityCard.Activity.CONVERSATION -> LearnKind.Conversation
            else -> LearnKind.Challenge
        }

/** The Trickster wears his own face; a mock, a review or a conversation its kind's mark. */
@Composable
internal fun WeeklyMark(weekly: WeeklyActivityCard) {
    if (weekly.kind == LearnKind.Challenge) Trickster(Modifier.size(16.dp)) else KindMark(weekly.kind)
}

/** The week's item, named by what the learner does. */
@Composable
internal fun weeklyName(weekly: WeeklyActivityCard): String =
    stringResource(
        when (weekly.activity) {
            WeeklyActivityCard.Activity.MOCK_EXAM -> R.string.session_block_mock_exam
            WeeklyActivityCard.Activity.CONVERSATION -> R.string.session_block_conversation
            else -> R.string.checkpoint_trickster
        },
    )

@Composable
private fun weeklyDayName(weekly: WeeklyActivityCard): String =
    stringResource(
        when {
            weekly.isFullReview -> R.string.today_week_full_review_name
            weekly.activity == WeeklyActivityCard.Activity.MOCK_EXAM -> R.string.today_week_mock_name
            weekly.activity == WeeklyActivityCard.Activity.CONVERSATION -> R.string.today_week_conversation_name
            else -> R.string.today_week_trickster_name
        },
    )

/** A conversation is a lesson like any other: its day and nothing to pass. */
@Composable
private fun WeeklyRow(
    weekly: WeeklyActivityCard,
    onOpen: (AppRoute) -> Unit,
) {
    val date = weekly.date?.toJavaLocalDate() ?: return
    val locale = currentLocale()
    val weekday = formatDate(date, locale, DateStyle.Weekday, date).replaceFirstChar { it.titlecase(locale) }
    val planItem = weekly.planItemId

    if (weekly.isFullReview) {
        ListRow(
            headline = { Text(stringResource(R.string.session_block_review)) },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            leading = { KindDot(LearnKind.Review) },
            supporting = { Text(listOf(weekday, stringResource(R.string.today_week_full_review_detail)).factsLine()) },
        )
        return
    }

    val questions = weekly.questions?.toInt()?.takeIf { it > 0 }
    val facts =
        listOfNotNull(
            weekday,
            questions?.let { pluralStringResource(R.plurals.session_block_questions, it, it) },
            weekly.timeLimitMinutes?.let { formatMinutes(it.toInt(), locale) },
        )

    ListRow(
        headline = { Text(weeklyName(weekly)) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        onClick = planItem?.let { { onOpen(AppRoute.Challenge(it.toString())) } },
        leading = { WeeklyMark(weekly) },
        supporting = { Text(facts.factsLine()) },
    )
}
