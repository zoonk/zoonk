package com.zoonk.android.feature.today

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SheetRow
import com.zoonk.android.ui.components.WeekDayCell
import com.zoonk.android.ui.components.WeekDaysRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.StudyWeek
import com.zoonk.api.models.TodayWeekDay
import kotlinx.datetime.toJavaLocalDate
import kotlin.math.ceil

/**
 * The week as Today's row, or in [full] beside the page (main's `WeekDaysSection`), and behind it each day's ring with the
 * time studied on it, then the week's summary.
 */
@Composable
internal fun TodayWeekRow(
    week: StudyWeek,
    modifier: Modifier,
    navigate: (AppRoute) -> Unit,
    opened: MutableState<Boolean>,
    full: Boolean = false,
) {
    val studied = remember(week) { StudiedWeek(week.days.map { StudiedDay(it.date, it.studied) }, week.today) }
    SheetRow(
        title = daysThisWeek(studied),
        row = { open -> if (full) WeekSection(studied, Modifier, open) else WeekRow(studied, modifier, open) },
        opened = opened,
    ) { close ->
        Column {
            week.days.forEachIndexed { index, day ->
                if (index > 0) HorizontalDivider()
                WeekDay(day, week)
            }
            HorizontalDivider()
            ListRow(
                headline = { Text(stringResource(R.string.today_weekly_summary)) },
                modifier = Modifier.bleed(LIST_ITEM_INSET),
                onClick = {
                    close()
                    navigate(AppRoute.Logbook)
                },
                leading = { PlaceMark(R.drawable.ic_event_note) },
            )
        }
    }
}

/** The week in full: "This week" and its days, over each day's ring and letter. The whole section opens the week. */
@Composable
private fun WeekSection(
    week: StudiedWeek,
    modifier: Modifier,
    open: () -> Unit,
) {
    val locale = currentLocale()
    val spoken = daysThisWeek(week)
    Column(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(ZoonkRadius.lg))
            .clickable(onClick = open)
            .clearAndSetSemantics {
                contentDescription = spoken
                role = Role.Button
                onClick { open().let { true } }
            },
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeader(
            stringResource(R.string.today_week_title),
            detail = week.daysStudied.takeIf { it > 0 }?.let { pluralStringResource(R.plurals.today_week_days, it, it) },
        )
        WeekDaysRow {
            week.days.forEach { day ->
                WeekDayCell(weekdayNames(locale).narrow.getValue(day.date.toJavaLocalDate().dayOfWeek), today = day.date == week.today) {
                    WeekDayRing(day, week.today)
                }
            }
        }
    }
}

@Composable
private fun WeekDay(
    day: TodayWeekDay,
    week: StudyWeek,
) {
    val locale = currentLocale()
    val today = day.date == week.today
    val quiet = !day.studied && !today
    val name =
        weekdayNames(locale)
            .full
            .getValue(day.date.toJavaLocalDate().dayOfWeek)
            .replaceFirstChar { it.titlecase(locale) }
    val minutes = ceil(day.seconds / SECONDS_PER_MINUTE).toInt()
    val time = if (minutes > 0) formatMinutes(minutes, locale) else null
    val status =
        when {
            day.studied -> stringResource(R.string.today_week_studied)
            today -> stringResource(R.string.today_week_today)
            else -> null
        }
    val spoken = listOfNotNull(status?.let { stringResource(R.string.today_week_day, name, it) } ?: name, time).factsLine()

    ListRow(
        headline = {
            Text(
                name,
                color = if (quiet) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                fontWeight = if (quiet) FontWeight.Normal else null,
            )
        },
        modifier = Modifier.bleed(LIST_ITEM_INSET).clearAndSetSemantics { contentDescription = spoken },
        leading = { WeekDayRing(StudiedDay(day.date, day.studied), week.today, key = true) },
        meta = time?.let { { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data) } },
    )
}

private const val SECONDS_PER_MINUTE = 60.0
