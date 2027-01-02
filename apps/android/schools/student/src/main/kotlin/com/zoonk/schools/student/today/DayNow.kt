package com.zoonk.schools.student.today

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.rememberNow
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import java.time.ZoneId

/** What day it is at their school. A day kept for an opening with no signal may be yesterday's, whose "tomorrow" is today. */
@Composable
internal fun kotlinx.datetime.LocalDate.dayNow(): LocalDate {
    val read = toJavaLocalDate()
    val now by rememberNow()
    val school = LocalPeopleHere.current.school ?: return read
    return maxOf(read, now.atZone(ZoneId.of(school.timeZone)).toLocalDate())
}
