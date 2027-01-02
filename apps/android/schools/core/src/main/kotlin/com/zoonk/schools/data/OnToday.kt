package com.zoonk.schools.data

import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.ListTodayOutputSchoolsInner
import kotlinx.datetime.LocalDate
import kotlinx.datetime.toKotlinLocalDate
import java.time.Instant
import java.time.ZoneId

/** What day it is at each of these schools, by its own clock. */
fun List<ListTodayOutputSchoolsInner>.daysAt(now: Instant): Map<String, LocalDate> =
    associate { it.id to now.atZone(ZoneId.of(it.timeZone)).toLocalDate().toKotlinLocalDate() }

/**
 * The day with only the classes that fall on it now. A phone keeps tomorrow's too, and the app may stay open past midnight, so a day is
 * never taken for the one it was read on.
 */
fun ListTodayOutput.at(now: Instant): ListTodayOutput {
    val days = schools.daysAt(now)
    return copy(
        meetings = meetings.filter { days[it.schoolId] == it.day },
        next = next?.takeIf { one -> days[one.schoolId]?.let { one.day > it } ?: true },
    )
}
