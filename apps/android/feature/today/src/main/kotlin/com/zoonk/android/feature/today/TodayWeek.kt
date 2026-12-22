package com.zoonk.android.feature.today

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.Resource
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SheetRow
import com.zoonk.android.ui.components.WeekDayCell
import com.zoonk.android.ui.components.WeekDaysRow
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.api.models.StudyWeek
import com.zoonk.api.models.WeeklyRecap
import kotlinx.datetime.toJavaLocalDate

/** The week as Today's row, or in [full] beside the page (main's `WeekDaysSection`), and behind it what it added up to. */
@Composable
internal fun TodayWeekRow(
    week: StudyWeek,
    recap: Resource<WeeklyRecap>?,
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
        TodayWeekSheet(week, recap) {
            close()
            navigate(AppRoute.Collection)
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
