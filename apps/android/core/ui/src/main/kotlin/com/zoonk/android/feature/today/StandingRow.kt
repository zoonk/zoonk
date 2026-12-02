package com.zoonk.android.feature.today

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.color
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.StudyWeekDay
import kotlinx.datetime.LocalDate

/** Where the learner stands against the plan; [First] is the plan's first day. */
enum class Standing { Ahead, Behind, First, OnTrack }

/**
 * Main's `StandingRow`: where the learner stands, as one row on Today and the Plan. A calendar mark, the standing as
 * the row's [title] ("Up to date", "Behind", "Day 1"), and the week as seven small rings, today's with a dot under it
 * and [markedDate]'s (the week's Trickster, conversation or mock) with a dot inside. TalkBack hears the week as a
 * count of the days studied.
 */
@Composable
fun StandingRow(
    title: String,
    standing: Standing,
    days: List<StudyWeekDay>,
    weekDate: LocalDate,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    markedDate: LocalDate? = null,
) {
    val studied = days.count { it.studied }
    val said = pluralStringResource(R.plurals.standing_days_studied, studied, studied)

    ListRow(
        headline = { Text(title) },
        modifier = modifier.semantics { contentDescription = "$title, $said" },
        onClick = onClick,
        chevron = false,
        leading = {
            Icon(
                painterResource(
                    when (standing) {
                        Standing.Behind -> R.drawable.ic_calendar_clock
                        Standing.First -> R.drawable.ic_flag
                        Standing.Ahead, Standing.OnTrack -> R.drawable.ic_event_available
                    },
                ),
                contentDescription = null,
                tint = if (standing == Standing.Behind) MaterialTheme.zoonk.warningText else MaterialTheme.colorScheme.onSurfaceVariant,
            )
        },
        trailing = { WeekRings(days, weekDate, markedDate) },
    )
}

@Composable
private fun WeekRings(
    days: List<StudyWeekDay>,
    weekDate: LocalDate,
    markedDate: LocalDate?,
) {
    Row(Modifier.clearAndSetSemantics {}, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        days.forEach { day ->
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp)) {
                WeekDayRing(day, weekDate, key = true) {
                    if (day.date == markedDate) Dot(LearnKind.Mock.color, 4)
                }
                if (day.isToday) Dot(MaterialTheme.colorScheme.onSurface, 3) else Box(Modifier.size(3.dp))
            }
        }
    }
}

@Composable
private fun Dot(
    color: Color,
    size: Int,
) {
    Box(Modifier.size(size.dp).background(color, CircleShape))
}
