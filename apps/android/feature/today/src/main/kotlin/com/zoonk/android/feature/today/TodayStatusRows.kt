package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.buddy.MissionsRing
import com.zoonk.android.feature.missions.BrainPowerReward
import com.zoonk.android.feature.missions.MissionRows
import com.zoonk.android.feature.plan.pace
import com.zoonk.android.feature.plan.paceText
import com.zoonk.android.feature.session.DayMission
import com.zoonk.android.feature.subscription.LessonAllowance
import com.zoonk.android.feature.subscription.ShownAllowance
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.components.AllowanceCells
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SheetRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.comesBackDay
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.PlanStatus
import com.zoonk.api.models.StudySession
import com.zoonk.api.models.StudyWeekDay
import com.zoonk.api.models.TodayProgress
import com.zoonk.api.models.WeeklyActivityCard

/**
 * Main's `TodayStatusRows`: where the learner stands, as rows. Once the day is done its summary leads them, then the
 * free lessons when few are left, the missions, and the week. Each but the summary opens a sheet titled by its row.
 */
@Composable
internal fun TodayStatusRows(
    model: TodayDayModel,
    aside: TodayAsideState,
    modifier: Modifier = Modifier,
) {
    val rows =
        buildList<@Composable () -> Unit> {
            if (model.state == StudySession.State.DONE) add { SummaryRow { aside.navigate(model.summaryRoute) } }
            model.allowance?.let { add { LimitRow(it) { aside.navigate(AppRoute.Subscription) } } }
            if (model.day.missions.isNotEmpty()) add { MissionsRow(model, aside) }
            if (model.day.week.days
                    .isNotEmpty()
            ) {
                add { WeekRow(model, aside) }
            }
        }
    if (rows.isEmpty()) return

    Column(modifier) {
        rows.forEachIndexed { index, row ->
            if (index > 0) HorizontalDivider()
            row()
        }
    }
}

@Composable
private fun RowIcon(icon: Int) {
    Icon(painterResource(icon), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
private fun SummaryRow(onOpen: () -> Unit) {
    ListRow(
        headline = { Text(stringResource(R.string.today_summary_row)) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        onClick = onOpen,
        leading = { RowIcon(R.drawable.ic_bar_chart) },
    )
}

/** The free lessons, from three left: cells, then what's left or the day more come back. */
@Composable
private fun LimitRow(
    shown: ShownAllowance,
    onSubscribe: () -> Unit,
) {
    val label = stringResource(R.string.limit_free_lessons)
    val locale = currentLocale()
    val whenWords =
        shown.limit?.let { comesBackDay(it) }
            ?: pluralStringResource(R.plurals.limit_left, shown.left, formatNumber(shown.left.toDouble(), locale))

    SheetRow(
        title = label,
        row = { open ->
            ListRow(
                headline = { Text(label) },
                modifier = Modifier.bleed(LIST_ITEM_INSET),
                onClick = open,
                chevron = false,
                leading = { RowIcon(R.drawable.ic_lock) },
                trailing = {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        AllowanceCells(shown.left, shown.total)
                        Text(
                            whenWords,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.zoonkType.data.withTabularFigures(),
                        )
                    }
                },
            )
        },
        footer = { close ->
            Button(onClick = {
                close()
                onSubscribe()
            }, Modifier.fillMaxWidth()) { Text(stringResource(R.string.subscription_subscribe)) }
        },
    ) { LessonAllowance(shown) }
}

/** The buddy's face wearing the day's missions as a ring, as the tab bar draws it. */
@Composable
private fun MissionsFace(
    model: TodayDayModel,
    aside: TodayAsideState,
    big: Boolean = false,
) {
    val missions = model.day.missions
    MissionsRing(missions.count(DayMission::done), missions.size, Modifier.size(if (big) 56.dp else 20.dp)) {
        Buddy(aside.buddy, Modifier.size(if (big) 44.dp else 16.dp), crop = BuddyCrop.Face)
    }
}

@Composable
private fun MissionsRow(
    model: TodayDayModel,
    aside: TodayAsideState,
) {
    val missions = model.day.missions
    val won = missions.all(DayMission::done) && model.day.fullMeal.earned
    val locale = currentLocale()
    val points =
        formatNumber(
            model.day.fullMeal.bonus
                .toDouble(),
            locale,
        )

    SheetRow(
        title = stringResource(R.string.today_missions_row),
        row = { open ->
            ListRow(
                headline = { Text(stringResource(if (won) R.string.missions_done else R.string.today_missions_row)) },
                modifier = Modifier.bleed(LIST_ITEM_INSET),
                onClick = open,
                chevron = false,
                leading = { MissionsFace(model, aside) },
                trailing = { BrainPowerReward(points, earned = won) { aside.navigate(AppRoute.StatsLevel) } },
            )
        },
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            MissionsFace(model, aside, big = true)
            val name = stringResource(R.string.missions_brain_power)
            Column(Modifier.clearAndSetSemantics { contentDescription = "+$points $name" }) {
                Text(
                    "+$points",
                    color = MaterialTheme.zoonk.brainText,
                    style = MaterialTheme.typography.displaySmall.withTabularFigures(),
                )
                Text(name, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.compact)
            }
        }
        MissionRows(
            missions,
            aside.buddy,
            aside.buddyName,
            onOpen = aside.onMission,
            opening = { mission -> model.missionTap(mission)?.equals(aside.pending()) == true },
            openFailed = { mission -> model.missionTap(mission)?.equals(aside.failed()) == true },
            weeklyCall =
                model.today.weeklyActivities.orEmpty().any {
                    it.activity == WeeklyActivityCard.Activity.CONVERSATION
                },
        )
    }
}

/** Main's `useStanding`: the standing row's mark and words. Behind says no count, which would read as a debt. */
@Composable
private fun standing(model: TodayDayModel): Pair<Standing, String> {
    val days = model.day.week.days
    val index = days.indexOfFirst { it.isToday }
    if (index > 0 && days.take(index).all { it.kind == StudyWeekDay.Kind.BEFORE_START }) {
        return Standing.First to stringResource(R.string.today_standing_first_day)
    }

    val status =
        when (val progress = model.today.progress) {
            is TodayProgress.TodayProgressPreparationValue -> progress.value.status
            is TodayProgress.TodayProgressLessonsValue -> progress.value.status
            else -> null
        }
    val pace = status?.pace ?: return Standing.OnTrack to stringResource(R.string.today_week_title)

    return when (status) {
        is PlanStatus.PlanStatusAheadValue -> Standing.Ahead to paceText(pace)
        is PlanStatus.PlanStatusBehindValue -> Standing.Behind to stringResource(R.string.today_standing_behind)
        is PlanStatus.PlanStatusNeedsAdjustingValue, is PlanStatus.PlanStatusPastDateValue -> Standing.Behind to paceText(pace)
        else -> Standing.OnTrack to paceText(pace)
    }
}

@Composable
private fun WeekRow(
    model: TodayDayModel,
    aside: TodayAsideState,
) {
    val week = model.day.week
    val weekDate = week.days.firstOrNull { it.isToday }?.date ?: model.day.localDate
    val (kind, title) = standing(model)
    val weeklies = model.today.weeklyActivities.orEmpty()

    SheetRow(
        title = title,
        row = { open ->
            StandingRow(
                title = title,
                standing = kind,
                days = week.days,
                weekDate = weekDate,
                onClick = open,
                modifier = Modifier.bleed(LIST_ITEM_INSET),
                markedDate = weeklies.firstOrNull()?.date,
            )
        },
    ) { close ->
        TodayWeekSheet(model, weekDate) { route ->
            close()
            aside.navigate(route)
        }
    }
}
