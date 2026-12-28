package com.zoonk.schools.family

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.DatePicker
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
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
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AnnounceAbsenceInput
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import com.zoonk.android.R as ZoonkR

private const val MOST_DAYS = 13L
private const val MAX_WHY = 1000

private enum class Picking { Starts, Ends }

/** "She won't come tomorrow", said before anybody has to ask, starting with [firstDay], the next one with class. [today] is the school's own. */
@Composable
internal fun SayAwaySheet(
    model: ChildViewModel,
    name: String,
    firstDay: LocalDate,
    today: LocalDate,
    onClose: () -> Unit,
) {
    var reason by rememberSaveable { mutableStateOf(AnnounceAbsenceInput.Reason.SICK) }
    var startsDay by rememberSaveable { mutableStateOf(firstDay.toEpochDay()) }
    var endsDay by rememberSaveable { mutableStateOf(firstDay.toEpochDay()) }
    var picking by rememberSaveable { mutableStateOf<Picking?>(null) }
    val starts = LocalDate.ofEpochDay(startsDay)
    val ends = LocalDate.ofEpochDay(endsDay)
    // Somebody comes later to one day.
    val isLater = reason == AnnounceAbsenceInput.Reason.LATER

    FamilySheet(
        title = name,
        action = stringResource(R.string.school_family_away_send),
        busy = model.busy != null,
        canSend = true,
        problem =
            model.problem?.let {
                when (it.reason) {
                    "alreadyAsked" -> stringResource(R.string.school_family_away_asked)
                    "alreadyKnown" -> stringResource(R.string.school_family_away_already_known)
                    "noClasses" -> stringResource(R.string.school_family_away_no_classes)
                    else -> stringResource(R.string.school_not_saved)
                }
            },
        onSend = { model.sayAway(reason, starts, if (isLater) starts else ends) },
        onClose = onClose,
    ) {
        SelectionChips {
            SelectionChip(
                stringResource(R.string.school_family_away_sick),
                selected = reason == AnnounceAbsenceInput.Reason.SICK,
                onClick = { reason = AnnounceAbsenceInput.Reason.SICK },
                role = Role.RadioButton,
            )
            SelectionChip(
                stringResource(R.string.school_family_away_later),
                selected = isLater,
                onClick = { reason = AnnounceAbsenceInput.Reason.LATER },
                role = Role.RadioButton,
            )
            SelectionChip(
                stringResource(R.string.school_family_away_other),
                selected = reason == AnnounceAbsenceInput.Reason.OTHER,
                onClick = { reason = AnnounceAbsenceInput.Reason.OTHER },
                role = Role.RadioButton,
            )
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            val first = if (isLater) R.string.school_family_away_day else R.string.school_family_away_starts
            DayPicked(stringResource(first), starts, today, divided = false) { picking = Picking.Starts }
            if (!isLater) {
                DayPicked(stringResource(R.string.school_family_away_ends), ends, today, divided = true) { picking = Picking.Ends }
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
