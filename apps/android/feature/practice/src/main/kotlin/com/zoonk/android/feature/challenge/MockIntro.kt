package com.zoonk.android.feature.challenge

import android.text.format.DateFormat
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.exam.AreaDot
import com.zoonk.android.feature.exam.areaSubjects
import com.zoonk.android.feature.mock.DurationBar
import com.zoonk.android.feature.mock.mockTitle
import com.zoonk.android.ui.components.DateLeaf
import com.zoonk.android.ui.components.DateLeafSize
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.Subject
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatTimeOfDay
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.Challenge
import com.zoonk.api.models.MockLeftOut
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalTime
import java.time.temporal.ChronoUnit

/**
 * Main's `MockIntro`: a scheduled mock's day as a date leaf beside how far off it is, its title, its
 * size drawn as a bar, the row that moves it, and how it's scored once it can start.
 */
@Composable
internal fun MockIntro(
    challenge: Challenge,
    starting: Boolean,
    onChangeDate: (() -> Unit)?,
) {
    Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
        MockWhen(challenge)
        Text(
            mockTitle(challenge.number ?: 1),
            Modifier.semantics { heading() },
            style = MaterialTheme.typography.headlineLarge,
        )
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            ShapeRow(challenge)
            if (onChangeDate != null && movable(challenge)) {
                ListDivider()
                ListRow(
                    headline = { Text(stringResource(R.string.mock_change_date)) },
                    onClick = onChangeDate,
                    enabled = !starting,
                    leading = { MarkIcon(R.drawable.ic_calendar_clock) },
                )
            }
        }
        MockRule(challenge)
    }
}

private fun movable(challenge: Challenge): Boolean =
    challenge.access != Challenge.Access.PLUS_REQUIRED &&
        challenge.date != null &&
        challenge.status in setOf(Challenge.Status.READY, Challenge.Status.UPCOMING, Challenge.Status.WAITING)

private fun isOpen(challenge: Challenge): Boolean =
    challenge.status == Challenge.Status.READY || challenge.status == Challenge.Status.STARTED

@Composable
private fun MockWhen(challenge: Challenge) {
    val date = challenge.date?.toJavaLocalDate() ?: return
    if (challenge.status == Challenge.Status.DONE) return
    val days =
        ChronoUnit.DAYS
            .between(challenge.today.toJavaLocalDate(), date)
            .toInt()
            .coerceAtLeast(0)
    val locale = currentLocale()
    val is24Hour = DateFormat.is24HourFormat(LocalContext.current)
    val time =
        challenge.startTime?.let { runCatching { LocalTime.parse(it) }.getOrNull() }?.let { formatTimeOfDay(it, locale, is24Hour) }

    Row(horizontalArrangement = Arrangement.spacedBy(24.dp), verticalAlignment = Alignment.CenterVertically) {
        DateLeaf(date, size = DateLeafSize.Page, soon = days <= 1)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (days <= 1) {
                Text(
                    stringResource(if (days == 1) R.string.challenge_tomorrow else R.string.challenge_today),
                    style = MaterialTheme.typography.displaySmall,
                    fontWeight = FontWeight.SemiBold,
                )
            } else {
                Readout(pluralStringResource(R.plurals.exam_days, days, days), style = MaterialTheme.typography.displayLarge)
            }
            time?.let {
                Text(
                    if (isOpen(challenge)) it else stringResource(R.string.mock_opens_at, it),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.zoonkType.data,
                )
            }
        }
    }
}

/** A one-subject mock is named after it; a day's name would list parts it may not ask. */
@Composable
private fun shapeName(challenge: Challenge): String {
    val section = challenge.sections.singleOrNull()
    val oneSubject = challenge.written.isEmpty() && challenge.leftOut.none { it.part == MockLeftOut.Part.WRITTEN_IN_FULL }
    return section?.name?.takeIf { oneSubject }
        ?: stringResource(if (challenge.fullLength) R.string.mock_full_length else R.string.mock_half_length)
}

@Composable
private fun ShapeRow(challenge: Challenge) {
    val written = challenge.written.filter { it.asked }
    val name = shapeName(challenge)
    val several = challenge.sections.size + written.size > 1
    var open by rememberSaveable { mutableStateOf(false) }
    val minutes = challenge.minutes
    val questions = challenge.questions?.takeIf { it > 0 }?.toInt()
    val dataStyle = MaterialTheme.zoonkType.data.copy(fontSize = MaterialTheme.typography.labelMedium.fontSize)

    ListRow(
        headline = {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(name)
                ShapeMarks(challenge)
            }
        },
        onClick = if (several) ({ open = true }) else null,
        leading = { MarkIcon(R.drawable.ic_timer, tint = MaterialTheme.zoonk.warning) },
        supporting =
            minutes?.let {
                { DurationBar(it, if (challenge.fullLength) it else it * 2, Modifier.padding(top = 10.dp), strong = true) }
            },
        meta = {
            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                questions?.let { Text(pluralStringResource(R.plurals.challenge_questions, it, it), style = dataStyle) }
                minutes?.let { Text(formatMinutes(it.toInt(), currentLocale()), style = dataStyle) }
            }
        },
    )

    if (open) TitledSheet(name, onDismiss = { open = false }) { MockSections(challenge) }
}

@Composable
private fun ShapeMarks(challenge: Challenge) {
    val areas = challenge.sections.mapNotNull { it.name }
    val written = challenge.written.filter { it.asked }
    if (areas.size < 2 && written.isEmpty()) return
    val subjects = areaSubjects(areas)
    val spoken = formatList(areas + written.map { it.name }, currentLocale())

    Row(
        Modifier.semantics(mergeDescendants = true) { contentDescription = spoken },
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (areas.size > 1) areas.forEach { AreaDot(subjects[it] ?: Subject.General) }
        if (written.isNotEmpty()) {
            Icon(
                painterResource(R.drawable.ic_edit),
                contentDescription = null,
                modifier = Modifier.size(14.dp),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

/** The sheet under the size row: each section and written part with its size. */
@Composable
private fun MockSections(challenge: Challenge) {
    val locale = currentLocale()
    val written = challenge.written.filter { it.asked }
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        challenge.sections.forEachIndexed { index, section ->
            if (index > 0) ListDivider()
            val count = section.questions.toInt()
            ListRow(
                headline = { Text(section.name ?: stringResource(R.string.challenge_section_questions)) },
                supporting = section.tools?.let { { Text(it) } },
                meta = {
                    val time = formatMinutes(section.minutes.toInt(), locale)
                    Text(pluralStringResource(R.plurals.challenge_section_size, count, count, time))
                },
            )
        }
        written.forEach { part ->
            ListDivider()
            ListRow(
                headline = { Text(part.name) },
                supporting = {
                    val tasks = part.tasks.map { task -> task.count?.let { "$it × ${task.description}" } ?: task.description }
                    Text(tasks.factsLine())
                },
                meta = part.minutes?.let { { Text(formatMinutes(it.toInt(), locale)) } },
            )
        }
    }
}

/** Main's `MockRule`: the penalty when wrong answers cost, else that the result waits for the end once it can start. */
@Composable
private fun MockRule(challenge: Challenge) {
    if (!challenge.netScored && !isOpen(challenge)) return
    RuleLine(scoringLine(challenge), if (challenge.netScored) R.drawable.ic_balance else R.drawable.ic_visibility_off)
}
