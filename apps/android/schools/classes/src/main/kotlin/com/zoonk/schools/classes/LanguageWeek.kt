package com.zoonk.schools.classes

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.GoalRing
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.QuietDisclosure
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.fitTo
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.scaffold.ResourceContent
import com.zoonk.schools.R
import com.zoonk.schools.api.models.MoveLanguageStudentInput
import com.zoonk.schools.api.models.SeeLanguageStudentInput
import com.zoonk.schools.api.models.SeeLanguageStudentOutput
import com.zoonk.schools.api.models.SeeLanguageWeeksOutput
import com.zoonk.schools.api.models.SeeLanguageWeeksOutputWeeksInner
import com.zoonk.schools.api.models.SeeLanguageWeeksOutputWeeksInnerStudentsInner
import com.zoonk.schools.api.models.SetWeeklyMinutesInput
import com.zoonk.schools.data.ClassesStore
import com.zoonk.schools.navigation.ClassDestination
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.FaceGrid
import com.zoonk.schools.ui.FaceResult
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.ProgressFace
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.StudentChoice
import com.zoonk.schools.ui.ThingHead
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.datetime.LocalDate
import kotlinx.datetime.toJavaLocalDate
import kotlinx.serialization.Serializable
import java.io.IOException
import java.util.UUID
import com.zoonk.android.R as ZoonkR

@Serializable
internal data class LanguageWeekPage(
    val subject: String,
    val title: String,
    val person: String? = null,
    val week: String? = null,
) : ClassDestination

private typealias Week = SeeLanguageWeeksOutputWeeksInner
private typealias Learner = SeeLanguageWeeksOutputWeeksInnerStudentsInner

@Composable
private fun Week.done(fallback: String): String {
    val asked = students.filter { it.target > 0 }
    if (asked.isEmpty()) return fallback
    return stringResource(R.string.school_language_progress, asked.count { it.minutes >= it.target }, asked.size)
}

@Composable
private fun LocalDate.label() = formatDate(toJavaLocalDate(), currentLocale(), DateStyle.Day, toJavaLocalDate())

@Composable
internal fun LanguageCover(
    subject: String,
    title: String,
    store: ClassesStore,
    navigator: SchoolNavigator,
) {
    val read = remember(subject) { store.weeks(subject) }
    val shown by read.collectShown()
    val report = shown.value ?: return
    val week = report.weeks.firstOrNull() ?: return
    val rule = report.rule
    val amount = rule?.minutes?.toInt() ?: 0
    val model = viewModel(key = subject) { LanguageChanges(store) }
    var edit by rememberSaveable(subject) { mutableStateOf(false) }
    val asked = week.students.filter { it.target > 0 }
    val open = { navigator.open(LanguageWeekPage(subject, title)) }

    val host = LocalSnackbarHostState.current
    val scope = rememberCoroutineScope()
    val starts = stringResource(R.string.school_language_from, report.starts.label())
    var afterSave by rememberSaveable(subject) { mutableStateOf<String?>(null) }

    fun save(
        number: Int,
        chosen: List<UUID> = emptyList(),
    ) {
        afterSave = starts.takeIf { number > 0 && report.starts > week.from }
        model.ask(SetWeeklyMinutesInput(classSubjectId = UUID.fromString(subject), enrollmentIds = chosen, minutes = number.toLong()))
    }
    VisitOf(model.visit)
    ActOn(model.changed) {
        edit = false
        afterSave?.let { message -> scope.launch { host.showSnackbar(message) } }
    }
    if (amount == 0 && asked.isEmpty() && report.own.isEmpty() && report.canTeach) {
        SchoolCover(
            stringResource(R.string.school_language_ask),
            PictureKind.Minutes,
            ground = CoverGround.Language,
            fields = { Amounts(null, enabled = !model.saving) { save(it) } },
            note = {
                TextButton({ edit = true }, Modifier.fillMaxWidth(), enabled = !model.saving) {
                    Text(stringResource(R.string.school_language_other))
                }
            },
        )
    } else {
        val weekly =
            if (amount > 0) {
                pluralStringResource(R.plurals.school_language_weekly, amount, amount)
            } else {
                stringResource(R.string.school_language_none)
            }
        val ahead = amount > 0 && report.starts > week.from && asked.isEmpty()
        // Until somebody has minutes to do, the title says how many they'll be.
        val line =
            when {
                asked.isNotEmpty() -> weekly
                ahead -> starts
                else -> stringResource(R.string.school_language_current)
            }
        SchoolCover(
            week.done(weekly),
            PictureKind.Minutes,
            ground = CoverGround.Language,
            line = line.takeUnless { report.canTeach },
            art = { size ->
                val done = asked.count { it.minutes >= it.target }
                GoalRing(done.toFloat() / asked.size.coerceAtLeast(1), size = size) {
                    KindPicture(PictureKind.Minutes, size * 0.72f)
                }
            },
            chip = {
                if (report.canTeach) {
                    TextButton(
                        { edit = true },
                        trailingIcon = { Icon(painterResource(ZoonkR.drawable.ic_unfold_more), null, Modifier.size(18.dp)) },
                        edge = ButtonEdge.Start,
                        colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.onSurfaceVariant),
                    ) { Text(line) }
                }
            },
        ) { CoverButton(stringResource(R.string.school_class_week), onClick = open) }
    }
    if (edit && report.canTeach) {
        val initial = amount.takeIf { it > 0 } ?: 20
        var tile by rememberSaveable { mutableStateOf(initial.takeIf { it in AMOUNTS }) }
        val field = rememberTextFieldState(if (initial in AMOUNTS) "" else initial.toString())
        val typed = field.text.isNotEmpty()
        LaunchedEffect(typed) { if (typed) tile = null }
        val all = week.students.map { it.enrollmentId.toString() }
        var selection by rememberSaveable {
            val current =
                rule
                    ?.enrollmentIds
                    .orEmpty()
                    .map { it.toString() }
                    .filter { it in all }
            mutableStateOf(current.takeIf { it.isNotEmpty() })
        }
        val picked = selection?.let { ids -> all.filter { it in ids } } ?: all
        val everyone = all.isNotEmpty() && all.size == picked.size
        val value = if (typed) field.text.toString().toIntOrNull() else tile
        TitledSheet(
            stringResource(R.string.school_language_week),
            onDismiss = { edit = false },
            footer = {
                if (model.failed) Text(stringResource(R.string.school_not_saved), color = MaterialTheme.colorScheme.error)
                CoverButton(
                    stringResource(R.string.school_note_save),
                    enabled = value != null && value in 1..300 && picked.isNotEmpty(),
                    busy = model.saving,
                ) {
                    if (value != null) save(value, if (everyone) emptyList() else picked.map(UUID::fromString))
                }
                if (amount > 0) {
                    TextButton({ save(0) }, Modifier.fillMaxWidth(), enabled = !model.saving) {
                        Text(stringResource(R.string.school_language_stop))
                    }
                }
            },
        ) {
            Amounts(value, enabled = !model.saving) { choice ->
                tile = choice
                field.edit { replace(0, length, "") }
            }
            OutlinedTextField(
                field,
                Modifier.fillMaxWidth(),
                label = stringResource(R.string.school_language_other),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                lineLimits = TextFieldLineLimits.SingleLine,
                inputTransformation = InputTransformation.fitTo(3),
            )
            val whom =
                if (everyone) {
                    stringResource(R.string.school_language_everyone)
                } else {
                    pluralStringResource(R.plurals.school_classes_students, picked.size, picked.size)
                }
            QuietDisclosure(whom) {
                SelectionChip(
                    stringResource(R.string.school_language_everyone),
                    selected = everyone,
                    enabled = !model.saving,
                    onClick = { selection = if (everyone) emptyList() else null },
                )
                FaceGrid {
                    for (student in week.students) {
                        val id = student.enrollmentId.toString()
                        val checked = id in picked
                        StudentChoice(
                            student.personId.toString(),
                            student.name.full,
                            checked,
                            student.name.short,
                            student.name.initials,
                            enabled = !model.saving,
                        ) { selection = if (checked) picked - id else picked + id }
                    }
                }
            }
            if (rule?.enrollmentIds?.isEmpty() == true) {
                for (own in report.own) {
                    val names = week.students.filter { it.enrollmentId in own.enrollmentIds }.map { it.name.short }
                    if (names.isNotEmpty()) {
                        Text(
                            pluralStringResource(
                                R.plurals.school_language_own,
                                own.minutes.toInt(),
                                formatList(names, currentLocale()),
                                own.minutes,
                            ),
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }
            }
            if (report.starts > week.from) Text(starts)
        }
    } else if (model.failed) {
        Text(stringResource(R.string.school_not_saved), color = MaterialTheme.colorScheme.error)
    }
}

private val AMOUNTS = listOf(10, 20, 30)

@Composable
private fun Amounts(
    minutes: Int?,
    enabled: Boolean = true,
    pick: (Int) -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        for (value in AMOUNTS) {
            val selected = minutes == value
            Surface(
                onClick = { pick(value) },
                modifier = Modifier.weight(1f).semantics { this.selected = selected },
                enabled = enabled,
                color = if (selected) colors.primary else colors.surfaceContainerHigh,
                shape = MaterialTheme.shapes.large,
            ) {
                Column(
                    Modifier.heightIn(min = 80.dp).padding(4.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(value.toString(), style = MaterialTheme.typography.headlineMedium)
                    Text(
                        stringResource(R.string.school_language_minutes),
                        style = MaterialTheme.typography.labelMedium,
                        textAlign = TextAlign.Center,
                    )
                }
            }
        }
    }
}

@Composable
internal fun LanguageWeek(
    page: LanguageWeekPage,
    store: ClassesStore,
    navigator: SchoolNavigator,
) {
    val resource = remember(page.subject) { store.weeks(page.subject) }
    val state by resource.collectShown()
    var editing by rememberSaveable(page) { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    var failed by rememberSaveable { mutableStateOf(false) }
    val weeks = state.value
    val export = if (page.person == null && weeks?.canExport == true) rememberDownload(weeks) { failed = it } else null
    val selected = weeks?.weeks?.find { it.from.toString() == page.week }
    val student = selected?.students?.find { it.personId.toString() == page.person }
    val placement =
        if (student != null && weeks.canTeach) {
            val request =
                SeeLanguageStudentInput(
                    classSubjectId = UUID.fromString(page.subject),
                    personId = student.personId,
                    courseId = weeks.courseId,
                )
            remember(request) { store.placement(request) }
        } else {
            null
        }
    val progress = placement?.collectShown()?.value
    val place = progress?.value
    ResourcePage(
        if (page.person == null) page.title else student?.name?.full ?: stringResource(R.string.school_language_week),
        resource,
        state,
        onBack = { navigator.back() },
        actions = {
            if (export != null || (!editing && !place?.chapters.isNullOrEmpty())) {
                Box {
                    IconButton({ menu = true }) {
                        Icon(painterResource(ZoonkR.drawable.ic_more_horiz), stringResource(R.string.school_class_more))
                    }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        if (export != null) {
                            DropdownMenuItem(
                                text = { Text(stringResource(R.string.school_language_download)) },
                                onClick = {
                                    menu = false
                                    export()
                                },
                            )
                        } else if (student != null) {
                            DropdownMenuItem(
                                text = { Text(stringResource(R.string.school_language_move, student.name.short)) },
                                onClick = {
                                    menu = false
                                    editing = true
                                },
                            )
                        }
                    }
                }
            }
        },
    ) { report ->
        var index by rememberSaveable(page) { mutableIntStateOf(0) }
        val week = if (page.week == null) report.weeks.getOrNull(index) else report.weeks.find { it.from.toString() == page.week }
        PageColumn {
            if (week == null || (page.person != null && student == null)) {
                SchoolCover(stringResource(R.string.school_language_none), PictureKind.Minutes, ground = CoverGround.Language)
            } else if (student == null) {
                ThingHead(
                    if (index == 0) {
                        stringResource(R.string.school_language_this)
                    } else {
                        stringResource(R.string.school_language_week_of, week.from.label())
                    },
                    line = week.done(stringResource(R.string.school_language_none)),
                    readout = {
                        if (report.weeks.size > 1) {
                            Row {
                                IconButton({ index++ }, enabled = index < report.weeks.lastIndex) {
                                    Icon(
                                        painterResource(ZoonkR.drawable.ic_chevron_left),
                                        stringResource(R.string.school_meetings_previous),
                                    )
                                }
                                IconButton({ index-- }, enabled = index > 0) {
                                    Icon(
                                        painterResource(ZoonkR.drawable.ic_chevron_right),
                                        stringResource(R.string.school_meetings_next),
                                    )
                                }
                            }
                        }
                    },
                )
                if (week.students.isEmpty()) {
                    SchoolCover(stringResource(R.string.school_class_no_students), PictureKind.LoginCard, ground = CoverGround.Calm)
                }
                val students =
                    week.students.sortedBy {
                        when {
                            it.target == 0L -> 2
                            it.minutes < it.target -> 0
                            else -> 1
                        }
                    }
                FaceGrid {
                    for (one in students) {
                        val id = one.personId.toString()
                        val minutes = stringResource(R.string.school_today_minutes, one.minutes)
                        val total =
                            if (one.target > 0) {
                                stringResource(R.string.school_language_of, one.minutes, one.target)
                            } else {
                                minutes
                            }
                        val description = listOf(one.name.full, total).joinToString()
                        FaceResult(id, one.name.initials, one.name.short, description, minutes, one.share) {
                            navigator.open(page.copy(person = id, week = week.from.toString()))
                        }
                    }
                }
                if (failed) Text(stringResource(R.string.school_not_saved), color = MaterialTheme.colorScheme.error)
            } else {
                StudentWeek(page, store, student, report, week, place, editing, navigator) { editing = false }
                if (progress != null && place == null) {
                    val scope = rememberCoroutineScope()
                    ResourceContent(progress, onRetry = { scope.launch { placement.refresh() } }) {}
                }
            }
        }
    }
}

private val Learner.share: Float?
    get() = if (target > 0) minutes.toFloat() / target else null

@Composable
private fun StudentWeek(
    page: LanguageWeekPage,
    store: ClassesStore,
    student: Learner,
    report: SeeLanguageWeeksOutput,
    week: Week,
    place: SeeLanguageStudentOutput?,
    editing: Boolean,
    navigator: SchoolNavigator,
    close: () -> Unit,
) {
    val model = viewModel { LanguageChanges(store) }
    VisitOf(model.visit)
    ActOn(model.changed) { close() }
    val at = place?.chapters?.firstOrNull { it.id == place.chapterId }
    ThingHead(if (editing) stringResource(R.string.school_language_move, student.name.short) else student.name.full)
    if (editing) {
        BackHandler(onBack = close)
        Doors {
            for (chapter in place?.chapters.orEmpty()) {
                Door(chapter.title, picture = chapter.picture, picked = at == chapter) {
                    if (at == chapter) {
                        close()
                    } else {
                        model.move(
                            MoveLanguageStudentInput(
                                classSubjectId = UUID.fromString(page.subject),
                                courseId = report.courseId,
                                personId = student.personId,
                                chapterId = chapter.id,
                            ),
                        )
                    }
                }
            }
        }
        TextButton(close, Modifier.fillMaxWidth(), enabled = !model.saving) { Text(stringResource(android.R.string.cancel)) }
    } else {
        val current = week == report.weeks.firstOrNull()
        val minutes = student.minutes
        val count = minutes.toString()
        val target = student.target.toString()
        val total =
            when {
                current && student.target > 0 -> stringResource(R.string.school_language_week_target, count, target)
                current -> stringResource(R.string.school_language_week_time, count)
                student.target > 0 -> stringResource(R.string.school_language_past_target, count, target, week.from.label())
                else -> stringResource(R.string.school_language_past_time, count, week.from.label())
            }
        val personId = student.personId.toString()
        val previous = model.undo
        val message =
            if (minutes < student.target && previous == null) {
                val person by remember(personId) { store.person(personId) }.collectShown()
                person.value?.writeHome(personId, report.classId.toString())
            } else {
                null
            }
        SchoolCover(
            total,
            PictureKind.Practice,
            line = at?.let { stringResource(R.string.school_language_working, it.title) },
            ground = CoverGround.Language,
            art = { ProgressFace(personId, student.name.initials, student.share, it) },
            actions =
                when {
                    previous != null -> {
                        {
                            CoverButton(stringResource(R.string.school_family_undo), enabled = !model.saving) {
                                model.move(previous, back = true)
                            }
                        }
                    }

                    message != null -> {
                        { CoverButton(stringResource(R.string.school_writing_to_family)) { navigator.open(message) } }
                    }

                    else -> {
                        null
                    }
                },
        )
        PracticeDays(student)
    }
    if (model.failed) Text(stringResource(R.string.school_not_saved), color = MaterialTheme.colorScheme.error)
}

@Composable
private fun PracticeDays(student: Learner) {
    val most = student.days.maxOfOrNull { it.seconds }?.coerceAtLeast(60) ?: 60L
    val names = weekdayNames(currentLocale())
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
        for (day in student.days) {
            val weekday = names.full.getValue(day.date.toJavaLocalDate().dayOfWeek)
            val minutes = if (day.seconds in 1L..59L) stringResource(R.string.school_language_less) else (day.seconds / 60).toString()
            val spoken = stringResource(R.string.school_language_day, weekday, minutes)
            Column(
                Modifier.weight(1f).clearAndSetSemantics { contentDescription = spoken },
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                if (day.seconds > 0) Text(minutes, style = MaterialTheme.typography.labelMedium)
                val colors = MaterialTheme.colorScheme
                val color = if (day.seconds > 0) colors.onSurface else colors.surfaceContainerHighest
                Box(
                    Modifier
                        .fillMaxWidth(0.67f)
                        .height(maxOf(4.dp, 72.dp * (day.seconds.toFloat() / most)))
                        .background(color, MaterialTheme.shapes.small),
                )
                Text(weekday.take(1), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
private fun rememberDownload(
    report: SeeLanguageWeeksOutput,
    onFailure: (Boolean) -> Unit,
): () -> Unit {
    val weeks = report.weeks.asReversed()
    val resolver = LocalContext.current.contentResolver
    val scope = rememberCoroutineScope()
    val heading = stringResource(R.string.school_language_student)
    val titles = weeks.map { "${it.from} (${stringResource(R.string.school_today_minutes, it.minutes)})" }
    val download =
        rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { file ->
            if (file == null) return@rememberLauncherForActivityResult
            scope.launch {
                val failed =
                    withContext(Dispatchers.IO) {
                        try {
                            val stream = resolver.openOutputStream(file) ?: return@withContext true
                            stream.bufferedWriter().use { out ->
                                fun row(cells: List<String>) {
                                    out.appendLine(
                                        cells.joinToString(",") { cell ->
                                            val first = cell.trimStart().firstOrNull()
                                            val value = if (first in listOf<Char?>('=', '+', '-', '@')) "'$cell" else cell
                                            "\"" + value.replace("\"", "\"\"") + "\""
                                        },
                                    )
                                }
                                row(listOf(heading) + titles)
                                val people = report.weeks.flatMap { it.students }.distinctBy { it.personId }
                                for (person in people) {
                                    row(
                                        listOf(person.name.full) +
                                            weeks.map { week ->
                                                week.students
                                                    .find { it.personId == person.personId }
                                                    ?.minutes
                                                    ?.toString()
                                                    .orEmpty()
                                            },
                                    )
                                }
                            }
                            false
                        } catch (_: IOException) {
                            true
                        }
                    }
                onFailure(failed)
            }
        }
    return { download.launch("minutes.csv") }
}
