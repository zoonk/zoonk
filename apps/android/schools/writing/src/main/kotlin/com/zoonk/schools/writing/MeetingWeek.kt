package com.zoonk.schools.writing

import android.text.format.DateFormat
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatTimeOfDay
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListMyMeetingsOutputInner
import com.zoonk.schools.api.models.OfferMeetingsInputEveningsInner
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.initialsOf
import com.zoonk.schools.ui.rememberNow
import kotlinx.datetime.toKotlinLocalDate
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import kotlin.time.toJavaInstant
import com.zoonk.android.R as ZoonkR

internal fun evenings(hours: List<LocalDateTime>): List<OfferMeetingsInputEveningsInner> {
    val result = mutableListOf<OfferMeetingsInputEveningsInner>()
    for (hour in hours.sorted()) {
        val day = hour.toLocalDate().toKotlinLocalDate()
        val starts = hour.toLocalTime().toString()
        val ends = if (hour.hour == 23) "23:59" else hour.plusHours(1).toLocalTime().toString()
        val last = result.lastOrNull()
        if (last?.day == day && last.ends == starts) {
            result[result.lastIndex] = last.copy(ends = ends)
        } else {
            result.add(OfferMeetingsInputEveningsInner(day, ends, starts))
        }
    }
    return result
}

private const val LAST_HOUR = 20

internal fun meetingDays(
    now: LocalDateTime,
    weeks: Int,
    dates: Set<LocalDate>,
): List<LocalDate> {
    val today = now.toLocalDate()
    val start = if (now.hour < LAST_HOUR || today in dates) today else today.plusDays(1)
    val first = start.plusWeeks(weeks.toLong())
    return (0L..6L).map { first.plusDays(it) }.filter { it.dayOfWeek.value <= 5 || it in dates }
}

@Composable
internal fun MeetingWeek(
    times: List<ListMyMeetingsOutputInner>,
    zone: ZoneId,
    picked: List<LocalDateTime>,
    onPick: (List<LocalDateTime>) -> Unit,
    onOpen: (List<ListMyMeetingsOutputInner>) -> Unit,
    onCustom: () -> Unit,
) {
    var weeks by rememberSaveable { mutableIntStateOf(0) }
    val clock by rememberNow()
    val now = clock.atZone(zone).toLocalDateTime()
    val all =
        remember(times, zone) {
            times.groupBy {
                it.startsAt
                    .toJavaInstant()
                    .atZone(zone)
                    .toLocalDateTime()
                    .truncatedTo(ChronoUnit.HOURS)
            }
        }
    val days = meetingDays(now, weeks, all.keys.mapTo(mutableSetOf()) { it.toLocalDate() })
    val offered = all.filterKeys { it.toLocalDate() in days }
    val first = minOf(15, offered.keys.minOfOrNull { it.hour } ?: 15)
    val last = maxOf(LAST_HOUR, offered.keys.maxOfOrNull { it.hour } ?: LAST_HOUR)
    val locale = currentLocale()
    val colors = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            IconButton({
                weeks--
            }, enabled = weeks > 0) {
                Icon(
                    painterResource(ZoonkR.drawable.ic_chevron_left),
                    stringResource(R.string.school_meetings_previous),
                )
            }
            IconButton(
                { weeks++ },
            ) { Icon(painterResource(ZoonkR.drawable.ic_chevron_right), stringResource(R.string.school_meetings_next)) }
        }
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val scale = glyphScale()
            val label = 60.dp * scale
            val cell = maxOf(52.dp * scale, (maxWidth - label - 4.dp * days.size) / days.size)
            val names = days.map { formatDate(it, locale, DateStyle.WeekdayDay) }
            val clock24 = DateFormat.is24HourFormat(LocalContext.current)
            val hours = (first..last).map { formatTimeOfDay(LocalTime.of(it, 0), locale, clock24) }
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.Bottom) {
                Column(Modifier.widthIn(min = label), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    for (time in hours) {
                        Box(Modifier.height(48.dp).padding(top = 4.dp)) {
                            Text(time, style = MaterialTheme.zoonkType.data, color = colors.onSurfaceVariant)
                        }
                    }
                }
                Column(Modifier.horizontalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.Bottom) {
                        days.forEachIndexed { index, day ->
                            val weekday = weekdayNames(locale).short.getValue(day.dayOfWeek)
                            Text(
                                "$weekday\n${formatDate(day, locale, DateStyle.DayNoYear)}",
                                Modifier.width(cell).clearAndSetSemantics { contentDescription = names[index] },
                                textAlign = TextAlign.Center,
                                style = MaterialTheme.typography.labelMedium,
                            )
                        }
                    }
                    for (hour in first..last) {
                        val time = hours[hour - first]
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                            days.forEachIndexed { index, day ->
                                val whenHere = day.atTime(hour, 0)
                                val here = offered[whenHere].orEmpty()
                                val booked = here.firstOrNull { it.childId != null }
                                val checked = whenHere in picked
                                val enabled = here.isNotEmpty() || checked || whenHere > now
                                val status =
                                    when {
                                        booked != null -> booked.child
                                        here.isNotEmpty() -> stringResource(R.string.school_meetings_free)
                                        else -> null
                                    }
                                val words = listOfNotNull(names[index], time, status).joinToString()
                                val fill =
                                    when {
                                        checked -> colors.onSurface
                                        here.isNotEmpty() -> colors.tertiary.copy(alpha = 0.15f)
                                        enabled -> colors.surfaceContainerHigh.copy(alpha = 0.6f)
                                        else -> colors.surfaceContainerHigh.copy(alpha = 0.25f)
                                    }
                                Box(
                                    Modifier
                                        .width(cell)
                                        .height(48.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(fill)
                                        .semantics { contentDescription = words }
                                        .toggleable(
                                            value = checked || here.isNotEmpty(),
                                            enabled = enabled,
                                            role = Role.Checkbox,
                                        ) {
                                            if (here.isNotEmpty()) {
                                                onOpen(here)
                                            } else {
                                                onPick(
                                                    if (checked) {
                                                        picked - whenHere
                                                    } else {
                                                        picked +
                                                            whenHere
                                                    },
                                                )
                                            }
                                        },
                                    contentAlignment = Alignment.Center,
                                ) {
                                    if (booked != null) {
                                        PersonFace(booked.childId ?: booked.id, initialsOf(booked.child.orEmpty()), size = 32.dp)
                                    } else if (checked || here.isNotEmpty()) {
                                        // A letter: families were asked. A check would read as picked just now.
                                        Icon(
                                            painterResource(if (checked) ZoonkR.drawable.ic_check else ZoonkR.drawable.ic_mail),
                                            null,
                                            Modifier.size(18.dp),
                                            tint = if (checked) colors.surface else colors.onTertiaryContainer,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        OutlinedButton(onCustom) { Text(stringResource(R.string.school_meetings_other)) }
    }
}
