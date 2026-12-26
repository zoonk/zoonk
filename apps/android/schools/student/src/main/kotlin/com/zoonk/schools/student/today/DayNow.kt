package com.zoonk.schools.student.today

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.rememberNow
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import java.time.ZoneId

/** What day it is at their school. A day kept for an opening with no signal may be yesterday's, whose "tomorrow" is today. */
@Composable
internal fun OpenMyDayOutput.dayNow(): LocalDate {
    val read = today.toJavaLocalDate()
    val now by rememberNow()
    val school = LocalPeopleHere.current.school ?: return read
    return maxOf(read, now.atZone(ZoneId.of(school.timeZone)).toLocalDate())
}
