package com.zoonk.schools.family

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.DatePicker
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.DatePickerDialog
import com.zoonk.android.ui.components.DetailRow
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AnnounceAbsenceInput
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.PictureKind
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import com.zoonk.android.R as ZoonkR

private const val MOST_DAYS = 13L
private const val MAX_WHY = 1000

private enum class Picking { Starts, Ends }

@Composable
internal fun SayAwaySheet(
    model: ChildViewModel,
    name: String,
    firstDay: LocalDate,
    today: LocalDate,
    classDays: List<LocalDate>,
    onClose: () -> Unit,
) {
    var selected by rememberSaveable { mutableStateOf<AnnounceAbsenceInput.Reason?>(null) }
    val suggestion = (classDays.firstOrNull() ?: firstDay).toEpochDay()
    var suggested by rememberSaveable { mutableStateOf(true) }
    var startsDay by rememberSaveable { mutableStateOf(suggestion) }
    var endsDay by rememberSaveable { mutableStateOf(suggestion) }
    var dates by rememberSaveable { mutableStateOf(classDays.isEmpty()) }
    var picking by rememberSaveable { mutableStateOf<Picking?>(null) }
    val starts = LocalDate.ofEpochDay(startsDay)
    val ends = LocalDate.ofEpochDay(endsDay)
    val reason = selected
    if (reason == null) {
        ReadSheet(stringResource(R.string.school_family_why_away, name), onClose) {
            Doors {
                Door(stringResource(R.string.school_family_away_sick), PictureKind.Sick) {
                    selected = AnnounceAbsenceInput.Reason.SICK
                }
                Door(stringResource(R.string.school_family_away_later), PictureKind.Late) {
                    endsDay = startsDay
                    selected = AnnounceAbsenceInput.Reason.LATER
                }
                Door(stringResource(R.string.school_family_away_other), PictureKind.Talk) {
                    selected = AnnounceAbsenceInput.Reason.OTHER
                }
            }
        }
        return
    }

    val isLater = reason == AnnounceAbsenceInput.Reason.LATER

    FamilySheet(
        title = stringResource(if (isLater) R.string.school_family_which_day else R.string.school_family_which_days),
        action = stringResource(R.string.school_family_away_send),
        busy = model.busy != null,
        canSend = true,
        problem =
            model.problem?.let {
                when (it.reason) {
                    "alreadyAsked" -> stringResource(R.string.school_family_away_asked)
                    "alreadyKnown" -> stringResource(R.string.school_family_away_already_known)
                    "isHere" -> stringResource(R.string.school_family_away_is_here)
                    "noClasses" -> stringResource(R.string.school_family_away_no_classes)
                    else -> stringResource(R.string.school_not_saved)
                }
            },
        onSend = { model.sayAway(reason, starts, if (isLater) starts else ends) },
        onClose = {
            selected = null
            model.forgetProblem()
        },
    ) {
        SelectionChips {
            classDays.forEach { day ->
                ClassDay(
                    day,
                    today,
                    selected = !dates && day in starts..ends,
                    onClick = {
                        val picked = day.toEpochDay()
                        val extend = !suggested && !dates && !isLater
                        suggested = false
                        when {
                            extend && day > ends && picked - startsDay <= MOST_DAYS -> {
                                endsDay = picked
                            }

                            extend && day < starts && endsDay - picked <= MOST_DAYS -> {
                                startsDay = picked
                            }

                            else -> {
                                startsDay = picked
                                endsDay = picked
                            }
                        }
                        dates = false
                    },
                    role = if (isLater) Role.RadioButton else Role.Checkbox,
                )
            }
        }
        if (classDays.isNotEmpty()) {
            SelectionChip(
                stringResource(if (isLater) R.string.school_family_other_day else R.string.school_family_other_days),
                selected = dates,
                onClick = { dates = true },
                role = Role.RadioButton,
            )
        }
        if (dates) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                val first = if (isLater) R.string.school_family_away_day else R.string.school_family_away_starts
                DayPicked(stringResource(first), starts, today, divided = false) { picking = Picking.Starts }
                if (!isLater) {
                    DayPicked(stringResource(R.string.school_family_away_ends), ends, today, divided = true) { picking = Picking.Ends }
                }
            }
        }
        OutlinedTextField(
            state = model.why,
            modifier = Modifier.fillMaxWidth(),
            label = stringResource(R.string.school_family_away_more),
            maxLength = MAX_WHY,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
        )
    }
    when (picking) {
        Picking.Starts -> {
            PickDay(starts, today..today.plusYears(1), onClose = { picking = null }) {
                startsDay = it.toEpochDay()
                // It never ends before it starts, nor goes past what the school takes at once.
                endsDay = endsDay.coerceIn(startsDay, startsDay + MOST_DAYS)
            }
        }

        Picking.Ends -> {
            PickDay(ends, starts..starts.plusDays(MOST_DAYS), onClose = { picking = null }) { endsDay = it.toEpochDay() }
        }

        null -> {}
    }
}

@Composable
private fun DayPicked(
    label: String,
    day: LocalDate,
    today: LocalDate,
    divided: Boolean,
    onPick: () -> Unit,
) {
    val shown = formatDate(day, currentLocale(), DateStyle.WeekdayDayShort, today)
    DetailRow(label, value = "", divided = divided, action = { TextButton(onClick = onPick, edge = ButtonEdge.End) { Text(shown) } })
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PickDay(
    day: LocalDate,
    within: ClosedRange<LocalDate>,
    onClose: () -> Unit,
    onPick: (LocalDate) -> Unit,
) {
    val state =
        rememberDatePickerState(
            initialSelectedDateMillis = day.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli(),
            yearRange = within.start.year..within.endInclusive.year,
            selectableDates =
                object : SelectableDates {
                    override fun isSelectableDate(utcTimeMillis: Long) = utcTimeMillis.toUtcDay() in within
                },
        )
    DatePickerDialog(
        onDismissRequest = onClose,
        confirmButton = {
            TextButton(
                onClick = {
                    state.selectedDateMillis?.let { onPick(it.toUtcDay()) }
                    onClose()
                },
                enabled = state.selectedDateMillis != null,
            ) { Text(stringResource(ZoonkR.string.onboarding_save)) }
        },
        dismissButton = { TextButton(onClick = onClose) { Text(stringResource(ZoonkR.string.onboarding_cancel)) } },
    ) { DatePicker(state) }
}

private fun Long.toUtcDay(): LocalDate = Instant.ofEpochMilli(this).atZone(ZoneOffset.UTC).toLocalDate()

@Composable
private fun ClassDay(
    day: LocalDate,
    today: LocalDate,
    selected: Boolean,
    role: Role,
    onClick: () -> Unit,
) {
    val locale = currentLocale()
    val label = formatDate(day, locale, DateStyle.WeekdayDay, today)
    val colors = MaterialTheme.colorScheme
    val ink = if (selected) colors.surface else colors.onSurface
    Column(
        Modifier
            .widthIn(min = 52.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(if (selected) colors.onSurface else colors.surfaceContainerHigh)
            .selectable(selected, role = role, onClick = onClick)
            .clearAndSetSemantics { contentDescription = label }
            .padding(horizontal = 6.dp, vertical = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(weekdayNames(locale).short.getValue(day.dayOfWeek), color = ink, style = MaterialTheme.typography.labelLarge)
        Text(formatNumber(day.dayOfMonth.toDouble(), locale), color = ink, style = MaterialTheme.typography.headlineSmall)
    }
}
