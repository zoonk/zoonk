package com.zoonk.schools.attendance

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.FilterChips
import com.zoonk.android.ui.components.FilterTab
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dividedRows
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeRollOutput
import com.zoonk.schools.api.models.SeeRollOutputCodesInner
import com.zoonk.schools.api.models.SeeRollOutputCodesInner.Meaning
import com.zoonk.schools.api.models.SeeRollOutputSlotsInner
import com.zoonk.schools.api.models.SeeRollOutputStudentsInner
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.FaceCells
import com.zoonk.schools.ui.FaceTile
import com.zoonk.schools.ui.FaceTone
import com.zoonk.schools.ui.PAGE_WIDTH
import com.zoonk.schools.ui.PickDay
import com.zoonk.schools.ui.SavedOnPhone
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.showClockTime
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import kotlinx.datetime.toKotlinLocalDate
import java.time.LocalDate
import com.zoonk.android.R as ZoonkR

/**
 * Everyone starts here, and a tap says who isn't. Nothing counts until "Done", which this phone keeps first and then sends, so it
 * takes three taps with a signal or without one.
 */
@Composable
fun AttendanceScreen(
    model: AttendanceViewModel,
    onBack: () -> Unit,
) {
    val resource = remember(model.place) { model.roll() }
    val state by key(resource) { resource.collectShown() }
    val fresh by resource.freshState.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()

    ResourceScaffold(state, onBack, onRetry = { scope.launch { resource.refresh() } }, onGoHome = onBack) { roll ->
        val waiting by model.onPhone.collectAsStateWithLifecycle(emptyList())
        val mine = roll.slot?.let { slot -> waiting.firstOrNull { it.content.isOf(roll.classId, roll.day, slot.slot) } }
        val base = remember(roll, mine) { RollBase(roll, mine) }
        Roll(roll, base, model, isOffline = fresh == LoadState.Failed(ApiError.Network), onBack)
    }
}

@Composable
private fun Roll(
    roll: SeeRollOutput,
    base: RollBase,
    model: AttendanceViewModel,
    isOffline: Boolean,
    onBack: () -> Unit,
) {
    val title = stringResource(R.string.school_attendance_title)
    val seen = model.seen
    if (seen != null) return RollCards(roll, seen, onSeen = model::see, onCancel = model::closeCards) { model.keepCards(roll, base) }
    val marks = model.marksOver(base)
    val missing = roll.students.size - roll.countHere(marks)
    val mayTake = roll.isOpen && roll.canChange
    val picked = roll.students.firstOrNull { it.enrollmentId == model.pickedId }
    val padding = pagePadding()

    PageScaffold(
        onBack = onBack,
        title = { Text(title) },
        // With no signal only today is on the phone.
        actions = {
            if (roll.isOpen) ClassAlerts(roll.students.filter { it.alerts.isNotEmpty() })
            if (mayTake && roll.hasCards) {
                val label = stringResource(R.string.school_attendance_use_cards)
                IconButton(onClick = model::openCards) { Icon(painterResource(R.drawable.ic_qr_code_scanner), contentDescription = label) }
            }
            if (!isOffline) AnotherDay(roll, onPick = { model.open(it, slot = null) })
        },
        bottomBar =
            if (mayTake) {
                {
                    Said(roll, marks, base.isTaken, picked) { code -> picked?.let { model.mark(base, it.enrollmentId, code) } }
                    TaskActions { main ->
                        Button(
                            onClick = {
                                model.finish(roll, base)
                                onBack()
                            },
                            main,
                        ) { Text(stringResource(R.string.school_attendance_done)) }
                    }
                }
            } else {
                null
            },
        columnWidth = PAGE_WIDTH,
    ) { bars ->
        LazyVerticalGrid(
            FaceCells(glyphScale()),
            Modifier.padding(bars).centeredColumn(PAGE_WIDTH),
            contentPadding = padding,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            wide("title") {
                Column(Modifier.padding(bottom = 14.dp), Arrangement.spacedBy(16.dp)) {
                    Title(roll, title, missing)
                    if (roll.slots.size > 1) Slots(roll, onPick = { model.open(roll.day, it) })
                    if (base.waiting?.wasTried == true) SavedOnPhone()
                    Found(roll.students.filter { it.found?.words != null && !roll.codes.of(marks[it.enrollmentId]).isHere })
                }
            }
            if (roll.isOpen) {
                items(roll.students, key = { it.enrollmentId }, contentType = { "face" }) { student ->
                    val code = roll.codes.of(marks[student.enrollmentId])
                    Student(student, code, roll.languages, enabled = roll.canChange) {
                        model.mark(base, student.enrollmentId, if (code == null) roll.codes.away else null)
                    }
                }
            } else {
                wide("closed") {
                    Text(
                        stringResource(R.string.school_attendance_no_class),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyLarge,
                    )
                }
            }
        }
    }
}

private fun LazyGridScope.wide(
    key: String,
    content: @Composable () -> Unit,
) = item(key, span = { GridItemSpan(maxLineSpan) }) { content() }

@Composable
private fun Title(
    roll: SeeRollOutput,
    title: String,
    missing: Int,
) {
    val slot =
        roll.slots
            .singleOrNull()
            ?.takeIf { roll.every == SeeRollOutput.Every.LESSON }
            ?.let { nameOf(it, roll) }
    val day = formatDate(roll.day.toJavaLocalDate(), currentLocale(), DateStyle.WeekdayDayShort, roll.today.toJavaLocalDate())
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        PageTitleRow(title) {
            if (roll.isOpen) {
                Readout(
                    stringResource(R.string.school_attendance_missing, missing, roll.students.size),
                    Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    MaterialTheme.typography.displaySmall,
                )
            }
        }
        Text(
            factsLine(roll.className, day, slot),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
private fun nameOf(
    slot: SeeRollOutputSlotsInner,
    roll: SeeRollOutput,
): String {
    val session =
        when (slot.slot) {
            1L -> R.string.school_attendance_morning
            2L -> R.string.school_attendance_afternoon
            3L -> R.string.school_attendance_evening
            else -> null
        }
    if (roll.every == SeeRollOutput.Every.SESSION) return session?.let { stringResource(it) } ?: slot.slot.toString()
    val subject = slot.subjectName?.readName(currentLocale().language, roll.languages)
    return listOfNotNull(slot.starts?.let { showClockTime(it) }, subject).joinToString(" ")
}

@Composable
private fun Slots(
    roll: SeeRollOutput,
    onPick: (Long) -> Unit,
) {
    val tabs =
        roll.slots.map { slot ->
            FilterTab(
                key = slot.slot.toString(),
                label = nameOf(slot, roll),
                count = 0,
                selected = slot.slot == roll.slot?.slot,
                leading = if (slot.isTaken) ({ DoneMark() }) else null,
            )
        }
    FilterChips(tabs, roll.className, onSelect = { key -> key?.toLong()?.let(onPick) })
}

@Composable
private fun Student(
    student: SeeRollOutputStudentsInner,
    code: SeeRollOutputCodesInner?,
    languages: List<String>,
    enabled: Boolean,
    onPress: () -> Unit,
) {
    val isLate = code?.meaning == Meaning.LATE
    val isAway = !code.isHere
    val note =
        listOfNotNull(
            code?.label?.readName(currentLocale().language, languages),
            stringResource(R.string.school_attendance_found).takeIf { isAway && student.found != null },
            student.told?.let {
                stringResource(if (it.comesLater) R.string.school_family_away_later else R.string.school_attendance_told)
            },
        ) + student.alerts
    FaceTile(
        initials = student.name.initials,
        name = student.name.short,
        fullName = student.name.full,
        note = note.joinToString(),
        isChecked = isAway,
        tone =
            when {
                isLate -> FaceTone.Outline
                isAway -> FaceTone.Solid
                else -> FaceTone.Plain
            },
        enabled = enabled,
        onPress = onPress,
        mark =
            when {
                isLate -> ZoonkR.drawable.ic_schedule
                isAway && student.found != null -> ZoonkR.drawable.ic_check
                student.told != null -> ZoonkR.drawable.ic_chat_bubble
                else -> null
            },
        warning = ZoonkR.drawable.ic_error.takeIf { student.alerts.isNotEmpty() },
    )
}

/**
 * What everyone with these students must know. The phone draws the faces from what it kept, which has no alerts, so this comes in after
 * them and sits in the bar, where it moves no face from under a finger. Whose it is opens in a sheet, since the class may be looking
 * at the same screen.
 */
@Composable
private fun ClassAlerts(students: List<SeeRollOutputStudentsInner>) {
    if (students.isEmpty()) return
    var isOpen by rememberSaveable { mutableStateOf(false) }
    val title = stringResource(R.string.school_attendance_alerts)
    TextButton(
        onClick = { isOpen = true },
        Modifier.semantics { contentDescription = "$title, ${students.size}" },
        leadingIcon = { MarkIcon(ZoonkR.drawable.ic_error, tint = MaterialTheme.zoonk.warning) },
    ) { Text(students.size.toString()) }
    if (!isOpen) return
    TitledSheet(title, onDismiss = { isOpen = false }) {
        DayRows(students) { student ->
            ListRow(
                headline = { Text(student.name.full) },
                supporting = {
                    Column { student.alerts.forEach { Text(it, color = MaterialTheme.colorScheme.onSurface) } }
                },
            )
        }
    }
}

/** Whoever isn't in the room and was looked for, and where they are. */
@Composable
private fun Found(students: List<SeeRollOutputStudentsInner>) {
    if (students.isEmpty()) return
    val label = stringResource(R.string.school_attendance_found)
    Column(Modifier.bleed(16.dp).dividedRows().semantics { contentDescription = label }) {
        students.forEachIndexed { index, student ->
            if (index > 0) ListDivider()
            ListRow(
                headline = { Text(student.name.full) },
                leading = { DoneMark() },
                supporting = { Text(student.found?.words.orEmpty()) },
            )
        }
    }
}

/** Late, or a reason, for whoever was tapped last. Its room is always there, so the button under it never moves. */
@Composable
private fun Said(
    roll: SeeRollOutput,
    marks: RollMarks,
    isTaken: Boolean,
    picked: SeeRollOutputStudentsInner?,
    onPick: (SeeRollOutputCodesInner) -> Unit,
) {
    // Beside large words there's no room for a name.
    val isLarge = LocalDensity.current.fontScale > LARGE_TEXT
    if (isLarge) {
        Column(Modifier.fillMaxWidth().heightIn(min = 104.dp), Arrangement.spacedBy(8.dp, Alignment.CenterVertically)) {
            if (picked == null) {
                NobodyPicked(marks, isTaken)
            } else {
                PickedName(picked)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Codes(roll, marks, picked, onPick) }
            }
        }
    } else {
        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            if (picked == null) {
                NobodyPicked(marks, isTaken)
            } else {
                PickedName(picked, Modifier.weight(1f))
                Codes(roll, marks, picked, onPick)
            }
        }
    }
}

private const val LARGE_TEXT = 1.3f

@Composable
private fun NobodyPicked(
    marks: RollMarks,
    isTaken: Boolean,
) {
    val words =
        when {
            !isTaken -> R.string.school_attendance_not_taken
            marks.isEmpty() -> R.string.school_attendance_everyone
            else -> return
        }
    Text(stringResource(words), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
}

@Composable
private fun PickedName(
    picked: SeeRollOutputStudentsInner,
    modifier: Modifier = Modifier,
) = Text(picked.name.short, modifier, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleMedium)

@Composable
private fun Codes(
    roll: SeeRollOutput,
    marks: RollMarks,
    picked: SeeRollOutputStudentsInner,
    onPick: (SeeRollOutputCodesInner) -> Unit,
) {
    val code = roll.codes.of(marks[picked.enrollmentId])
    val quick = listOfNotNull(roll.codes.find(Meaning.UNEXCUSED), roll.codes.find(Meaning.LATE))
    val language = currentLocale().language
    quick.forEach { SelectionChip(it.label.readName(language, roll.languages), it == code, onClick = { onPick(it) }) }
    val reasons = roll.codes - quick.toSet()
    if (reasons.isNotEmpty()) Why(picked, reasons, code, roll.languages, onPick)
}

@Composable
private fun Why(
    student: SeeRollOutputStudentsInner,
    reasons: List<SeeRollOutputCodesInner>,
    code: SeeRollOutputCodesInner?,
    languages: List<String>,
    onPick: (SeeRollOutputCodesInner) -> Unit,
) {
    var isOpen by rememberSaveable(student.enrollmentId) { mutableStateOf(false) }
    val language = currentLocale().language
    val picked = reasons.firstOrNull { it == code }
    SelectionChip(
        picked?.label?.readName(language, languages) ?: stringResource(R.string.school_attendance_why),
        picked != null,
        onClick = { isOpen = true },
    )
    if (!isOpen) return
    TitledSheet(student.name.full, onDismiss = { isOpen = false }) {
        student.told?.let { told ->
            if (told.comesLater) {
                Text(stringResource(R.string.school_family_away_later), style = MaterialTheme.typography.titleSmall)
            }
            told.words?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
        }
        DayRows(reasons) { reason ->
            ListRow(
                headline = { Text(reason.label.readName(language, languages)) },
                onClick = {
                    onPick(reason)
                    isOpen = false
                },
                trailing = if (reason == picked) ({ DoneMark() }) else null,
                chevron = false,
            )
        }
    }
}

@Composable
private fun AnotherDay(
    roll: SeeRollOutput,
    onPick: (kotlinx.datetime.LocalDate) -> Unit,
) {
    var isOpen by rememberSaveable { mutableStateOf(false) }
    IconButton(onClick = { isOpen = true }) {
        Icon(painterResource(ZoonkR.drawable.ic_calendar_month), stringResource(R.string.school_attendance_another_day))
    }
    if (isOpen) {
        PickDay(
            roll.day.toJavaLocalDate(),
            roll.yearStarts.toJavaLocalDate(),
            roll.today.toJavaLocalDate(),
            onDismiss = { isOpen = false },
        ) {
            isOpen = false
            if (it != roll.day.toJavaLocalDate()) onPick(it.toKotlinLocalDate())
        }
    }
}
