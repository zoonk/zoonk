package com.zoonk.android.feature.home

import com.zoonk.api.models.LearnQuietRow
import kotlinx.datetime.LocalDate
import java.util.UUID

/**
 * One visit to a goal's day: the notice Learn named when it opened, so
 * answering shows what the answer did; the next notice waits for the next visit. The visit opens on
 * Learn's first settled read, or on the one whose notice the learner answers, never on the stored day
 * shown while a newer read loads.
 */
data class NoticeHold(
    val goalId: UUID,
    val date: LocalDate,
    val kind: LearnQuietRow.Kind?,
)

fun NoticeHold?.next(
    goalId: UUID,
    date: LocalDate,
    picked: LearnQuietRow.Kind?,
    opens: Boolean,
): NoticeHold? {
    val visit = this?.takeIf { it.goalId == goalId && it.date == date }
    if (!opens) return visit
    return NoticeHold(goalId, date, kind = visit?.kind ?: picked)
}
