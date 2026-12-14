package com.zoonk.android.feature.today

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.WHOLE_HEADLINE
import com.zoonk.android.ui.components.WeekDayLetter
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.weekdayNames
import kotlinx.datetime.toJavaLocalDate

/**
 * The week as one row: how many days the learner studied, on one line, and the seven rings, today's with a dot under it,
 * moving under the words where both don't fit.
 */
@Composable
fun WeekRow(
    week: StudiedWeek,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
) {
    ListRow(
        headline = { Text(daysThisWeek(week)) },
        modifier = modifier,
        onClick = onClick,
        leading = { PlaceMark(R.drawable.ic_event_available) },
        headlineBasis = WHOLE_HEADLINE,
        meta = {
            val names = weekdayNames(currentLocale())
            Row(Modifier.clearAndSetSemantics {}, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                week.days.forEach { day ->
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        WeekDayLetter(names.narrow.getValue(day.date.toJavaLocalDate().dayOfWeek), day.date == week.today)
                        WeekDayRing(day, week.today, key = true)
                        TodayDot(shown = day.date == week.today)
                    }
                }
            }
        },
    )
}

/** "3 days this week"; before the week's first day, only "This week": zero would read as a shortfall. */
@Composable
fun daysThisWeek(week: StudiedWeek): String =
    if (week.daysStudied == 0) {
        stringResource(R.string.today_week_title)
    } else {
        pluralStringResource(R.plurals.story_days_this_week, week.daysStudied, week.daysStudied)
    }

@Composable
private fun TodayDot(shown: Boolean) {
    Box(Modifier.size(3.dp).alpha(if (shown) 1f else 0f).background(MaterialTheme.colorScheme.onSurface, CircleShape))
}
