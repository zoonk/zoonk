package com.zoonk.schools.attendance

import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.res.stringResource
import com.zoonk.android.ui.components.DatePickerDialog
import com.zoonk.android.ui.components.TextButton
import com.zoonk.schools.R
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

/** Any day from [first] to [last], in Material's own calendar. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PickDay(
    day: LocalDate,
    first: LocalDate,
    last: LocalDate,
    onDismiss: () -> Unit,
    onPick: (LocalDate) -> Unit,
) {
    val dates =
        remember(first, last) {
            object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long) = utcTimeMillis.asDay() in first..last

                override fun isSelectableYear(year: Int) = year in first.year..last.year
            }
        }
    val state = rememberDatePickerState(day.asMillis(), yearRange = first.year..last.year, selectableDates = dates)
    DatePickerDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton(onClick = { state.selectedDateMillis?.let { onPick(it.asDay()) } }, enabled = state.selectedDateMillis != null) {
                Text(stringResource(R.string.school_attendance_done))
            }
        },
    ) {
        DatePicker(
            state,
            title = null,
            headline = null,
            showModeToggle = false,
            colors = DatePickerDefaults.colors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        )
    }
}

/** The date picker counts days as UTC midnights. */
private fun LocalDate.asMillis() = atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()

private fun Long.asDay(): LocalDate = Instant.ofEpochMilli(this).atZone(ZoneOffset.UTC).toLocalDate()
