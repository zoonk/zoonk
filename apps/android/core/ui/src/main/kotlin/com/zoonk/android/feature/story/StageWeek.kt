package com.zoonk.android.feature.story

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.scale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.today.StudiedDay
import com.zoonk.android.feature.today.StudiedWeek
import com.zoonk.android.feature.today.WeekDayRing
import com.zoonk.android.ui.components.GoalRing
import com.zoonk.android.ui.components.celebrates
import com.zoonk.android.ui.components.stageSize
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.theme.ZoonkMotion
import kotlinx.datetime.DatePeriod
import kotlinx.datetime.LocalDate
import kotlinx.datetime.plus
import kotlinx.datetime.toJavaLocalDate

/** The week as a story screen's object: today's ring the large one, closed. With [bell], tomorrow's holds a reminder's bell. */
@Composable
internal fun StageWeek(
    week: StudiedWeek,
    bell: Boolean = false,
) {
    val names = weekdayNames(currentLocale())
    val tomorrow = week.today.plus(DatePeriod(days = 1))
    val todaySize = stageSize(short = 40.dp, phone = 56.dp, wide = 64.dp)
    val daySize = stageSize(short = 24.dp, phone = 36.dp, wide = 40.dp)

    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Bottom) {
        shownDays(week, withTomorrow = bell).forEach { day ->
            val weekday = day.date.toJavaLocalDate().dayOfWeek
            val today = day.date == week.today
            val rings = bell && day.date == tomorrow
            val status =
                when {
                    rings -> stringResource(R.string.story_reminder_day)
                    day.studied -> stringResource(R.string.today_week_studied)
                    else -> null
                }
            val name = names.full.getValue(weekday)
            val spoken = status?.let { stringResource(R.string.today_week_day, name, it) } ?: name
            Column(
                Modifier.clearAndSetSemantics { contentDescription = spoken },
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Box(Modifier.height(todaySize), contentAlignment = Alignment.Center) {
                    when {
                        today && day.studied -> TodayClosed(todaySize)
                        rings -> BellRing(daySize)
                        else -> WeekDayRing(day, week.today, size = if (today) todaySize else daySize)
                    }
                }
                Text(
                    names.narrow.getValue(weekday),
                    color = if (today) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelMedium,
                )
            }
        }
    }
}

/** On a Sunday, tomorrow is next week's Monday, so it takes the place of the Monday behind. */
internal fun shownDays(
    week: StudiedWeek,
    withTomorrow: Boolean,
): List<StudiedDay> {
    val tomorrow: LocalDate = week.today.plus(DatePeriod(days = 1))
    if (!withTomorrow || week.days.any { it.date == tomorrow }) return week.days
    return week.days.drop(1) + StudiedDay(tomorrow, studied = false)
}

@Composable
private fun BellRing(size: Dp) {
    GoalRing(share = 1f, size = size, quiet = true) {
        Icon(
            painterResource(R.drawable.ic_notifications),
            contentDescription = null,
            modifier = Modifier.size(size / 2),
            tint = MaterialTheme.colorScheme.onTertiaryContainer,
        )
    }
}

@Composable
private fun TodayClosed(size: Dp) {
    val arrives = celebrates()
    val success = MaterialTheme.colorScheme.tertiary
    val settle = remember { Animatable(if (arrives) SETTLE_FROM else 1f) }
    LaunchedEffect(Unit) { if (arrives) settle.animateTo(1f, tween(SETTLE_MILLIS, easing = ZoonkMotion.EaseSpring)) }

    Box(
        Modifier
            .size(size)
            .scale(settle.value)
            .drawBehind { drawCircle(success.copy(alpha = HALO_ALPHA), radius = this.size.minDimension / 2 + 7.dp.toPx()) }
            .background(success, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        Icon(painterResource(R.drawable.ic_check), null, Modifier.size(size / 2), tint = MaterialTheme.colorScheme.background)
    }
}

private const val SETTLE_FROM = 0.6f
private const val SETTLE_MILLIS = 650
private const val HALO_ALPHA = 0.18f
