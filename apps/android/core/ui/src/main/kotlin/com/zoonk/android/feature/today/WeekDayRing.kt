package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.GoalRing
import com.zoonk.android.ui.components.GoalRingTrack
import com.zoonk.android.ui.components.WEEK_RING
import kotlinx.datetime.LocalDate

@Immutable
data class StudiedDay(
    val date: LocalDate,
    val studied: Boolean,
)

/** The learner's week, Monday first: a day was studied or it wasn't, in any goal. */
@Immutable
data class StudiedWeek(
    val days: List<StudiedDay>,
    val today: LocalDate,
) {
    val daysStudied: Int = days.count { it.studied }
}

/** A day's ring: closed once the learner studied. A [key] ring is the small one a row's week draws. */
@Composable
fun WeekDayRing(
    day: StudiedDay,
    today: LocalDate,
    key: Boolean = false,
    size: Dp = if (key) KEY_RING else WEEK_RING,
) {
    GoalRing(
        share = if (day.studied) 1f else 0f,
        track = if (day.date == today) GoalRingTrack.Today else GoalRingTrack.Week,
        size = size,
        key = key,
    ) {
        if (day.studied) DoneMark(if (key) Modifier.size(10.dp) else Modifier)
    }
}

private val KEY_RING = 14.dp
