package com.zoonk.schools.writing

import android.text.format.DateFormat
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.rememberTextFieldState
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
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.MenuSelect
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.components.TimeOfDayDialog
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatTimeOfDay
import com.zoonk.schools.R
import com.zoonk.schools.api.models.OfferMeetingsInput
import com.zoonk.schools.api.models.OfferMeetingsInputEveningsInner
import com.zoonk.schools.ui.PickDay
import com.zoonk.schools.ui.showClockTime
import kotlinx.datetime.toJavaLocalDate
import kotlinx.datetime.toKotlinLocalDate
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.UUID
import com.zoonk.android.R as ZoonkR

private val LENGTHS = listOf(10, 15, 20, 30)
private const val MOST_LETTERS = 300
private const val MONTHS_AHEAD = 12L
private val HOUR = DateTimeFormatter.ofPattern("HH:mm")

/** How a meeting happens. */
private enum class Way(
    val how: OfferMeetingsInput.How,
    @param:StringRes val words: Int,
    /** What says where, or null when nothing does. */
    @param:StringRes val place: Int?,
) {
    InPerson(OfferMeetingsInput.How.IN_PERSON, R.string.school_meetings_in_person, R.string.school_meetings_room),
    Phone(OfferMeetingsInput.How.PHONE, R.string.school_meetings_phone, null),
    Video(OfferMeetingsInput.How.VIDEO, R.string.school_meetings_video, R.string.school_meetings_link),
}

/** An evening, how long each talk is and where, said once. Every family of the class gets to pick. */
@Composable
internal fun OfferTimes(
    /** Each class's id and name. */
    classes: List<Pair<String, String>>,
    timeZone: String,
    model: MeetingsViewModel,
    picked: List<LocalDateTime>,
    onClose: () -> Unit,
    onOffered: () -> Unit,
) {
    val today = LocalDate.now(ZoneId.of(timeZone))
    var pickedId by rememberSaveable { mutableStateOf<String?>(null) }
    val selected = if (pickedId == null) classes.firstOrNull() else classes.firstOrNull { it.first == pickedId }
    val classId = selected?.first
    var day by rememberSaveable { mutableStateOf(today.plusDays(1)) }
    var starts by rememberSaveable { mutableStateOf(LocalTime.of(18, 0)) }
    var ends by rememberSaveable { mutableStateOf(LocalTime.of(20, 0)) }
    var minutes by rememberSaveable { mutableStateOf(LENGTHS.first()) }
    var way by rememberSaveable { mutableStateOf(Way.InPerson) }
    val place = rememberTextFieldState()
    val needsLink = way == Way.Video && place.text.isBlank()

    VisitOf(model.offering)
    ActOn(model.offered) { onOffered() }

    TitledSheet(
        if (picked.isEmpty()) {
            stringResource(R.string.school_meetings_other)
        } else {
            pluralStringResource(R.plurals.school_meetings_count, picked.size, picked.size)
        },
        onDismiss = { if (!model.isOffering) onClose() },
        footer = {
            model.failed?.let { InlineFailure(stringResource(it)) }
            Button(
                onClick = {
                    val ranges =
                        if (picked.isEmpty()) {
                            listOf(OfferMeetingsInputEveningsInner(day.toKotlinLocalDate(), ends.format(HOUR), starts.format(HOUR)))
                        } else {
                            evenings(picked)
                        }
                    val where =
                        place.text
                            .toString()
                            .trim()
                            .takeIf { way.place != null && it.isNotEmpty() }
                    classId?.let {
                        model.offer(OfferMeetingsInput(UUID.fromString(it), ranges, way.how, minutes.toLong(), null, "", where))
                    }
                },
                Modifier.fillMaxWidth(),
                enabled = classId != null && starts < ends && !needsLink,
                busy = model.isOffering,
                size = ButtonSize.Large,
            ) {
                if (selected == null) {
                    Text(stringResource(R.string.school_messages_send))
                } else {
                    Text(stringResource(R.string.school_meetings_ask, selected.second))
                }
            }
        },
    ) {
        if (model.isOffering) Sending()
        Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
            if (classes.size > 1) {
                MenuSelect(
                    stringResource(R.string.school_meetings_class),
                    classes,
                    selected,
                    optionLabel = { it.second },
                    onPick = { pickedId = it.first },
                )
            }
            if (picked.isEmpty()) {
                DayField(day, today) { day = it }
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    TimeField(R.string.school_meetings_starts, starts, Modifier.weight(1f)) { starts = it }
                    TimeField(R.string.school_meetings_ends, ends, Modifier.weight(1f)) { ends = it }
                }
            } else {
                for (range in evenings(picked)) {
                    val date = formatDate(range.day.toJavaLocalDate(), currentLocale(), DateStyle.WeekdayDay)
                    Text("$date, ${showClockTime(range.starts)}–${showClockTime(range.ends)}")
                }
            }
            Labeled(R.string.school_meetings_each) {
                SelectionChips {
                    LENGTHS.forEach { length ->
                        val words = stringResource(R.string.school_today_minutes, length)
                        SelectionChip(words, length == minutes, { minutes = length }, role = Role.RadioButton)
                    }
                }
            }
            Labeled(R.string.school_meetings_how) {
                SelectionChips {
                    Way.entries.forEach { SelectionChip(stringResource(it.words), it == way, { way = it }, role = Role.RadioButton) }
                }
            }
            way.place?.let { label ->
                OutlinedTextField(
                    place,
                    Modifier.fillMaxWidth(),
                    label = stringResource(label),
                    maxLength = MOST_LETTERS,
                    keyboardOptions = KeyboardOptions(keyboardType = if (way == Way.Video) KeyboardType.Uri else KeyboardType.Text),
                )
            }
        }
    }
}

@Composable
private fun DayField(
    day: LocalDate,
    first: LocalDate,
    onPick: (LocalDate) -> Unit,
) {
    var isOpen by rememberSaveable { mutableStateOf(false) }
    val shown = formatDate(day, currentLocale(), DateStyle.WeekdayDay)
    PickField(R.string.school_meetings_day, shown, ZoonkR.drawable.ic_calendar_month) { isOpen = true }
    if (isOpen) {
        PickDay(day, first, first.plusMonths(MONTHS_AHEAD), onDismiss = { isOpen = false }) {
            isOpen = false
            onPick(it)
        }
    }
}

@Composable
private fun TimeField(
    @StringRes label: Int,
    time: LocalTime,
    modifier: Modifier,
    onPick: (LocalTime) -> Unit,
) {
    var isOpen by rememberSaveable { mutableStateOf(false) }
    val shown = formatTimeOfDay(time, currentLocale(), DateFormat.is24HourFormat(LocalContext.current))
    PickField(label, shown, ZoonkR.drawable.ic_schedule, modifier) { isOpen = true }
    if (isOpen) {
        TimeOfDayDialog(
            time,
            stringResource(label),
            stringResource(R.string.school_attendance_done),
            stringResource(R.string.school_cancel),
            onPick,
            onDismiss = { isOpen = false },
        )
    }
}

@Composable
private fun PickField(
    @StringRes label: Int,
    shown: String,
    @DrawableRes icon: Int,
    modifier: Modifier = Modifier,
    onOpen: () -> Unit,
) {
    val words = stringResource(label)
    Column(modifier, Arrangement.spacedBy(8.dp), Alignment.Start) {
        Text(words, style = MaterialTheme.typography.labelLarge)
        OutlinedButton(
            onOpen,
            Modifier.fillMaxWidth().semantics { contentDescription = "$words, $shown" },
            size = ButtonSize.Large,
            leadingIcon = { ButtonIcon(icon) },
        ) { Text(shown) }
    }
}
