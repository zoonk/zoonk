package com.zoonk.schools.classes

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.QuietDisclosure
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.scaffold.ResourceContent
import com.zoonk.schools.R
import com.zoonk.schools.api.models.MoveLanguageStudentInput
import com.zoonk.schools.api.models.SeeLanguageStudentInput
import com.zoonk.schools.api.models.SeeLanguageWeeksOutput
import com.zoonk.schools.api.models.SeeLanguageWeeksOutputWeeksInner
import com.zoonk.schools.api.models.SeeLanguageWeeksOutputWeeksInnerStudentsInner
import com.zoonk.schools.api.models.SetWeeklyMinutesInput
import com.zoonk.schools.data.ClassesStore
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SchoolPage
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.FaceGrid
import com.zoonk.schools.ui.FaceStack
import com.zoonk.schools.ui.FaceTile
import com.zoonk.schools.ui.FaceTone
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.Pager
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SchoolPerson
import com.zoonk.schools.ui.ThingHead
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.datetime.LocalDate
import kotlinx.datetime.toJavaLocalDate
import kotlinx.serialization.Serializable
import java.io.IOException
import java.util.UUID

@Serializable
internal data class LanguageWeekPage(val subject: String, val title: String, val person: String? = null, val week: String? = null) : SchoolPage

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
internal fun LanguageCover(subject: String, title: String, store: ClassesStore, navigator: SchoolNavigator) {
    val read = remember(subject) { store.weeks(subject) }
    val shown by read.collectShown()
    val report = shown.value ?: return
    val week = report.weeks.firstOrNull() ?: return
    val rule = report.rule
    val amount = rule?.minutes?.toInt() ?: 0
    val model = viewModel(key = subject) { LanguageChanges(store) }
    var edit by rememberSaveable(subject) { mutableStateOf(false) }
    val people = week.students.map { SchoolPerson(it.personId.toString(), it.name.full) }
    val open = { navigator.open(LanguageWeekPage(subject, title)) }
    fun save(number: Int, chosen: List<UUID> = emptyList()) {
        model.ask(SetWeeklyMinutesInput(classSubjectId = UUID.fromString(subject), enrollmentIds = chosen, minutes = number.toLong()))
    }
    VisitOf(model.visit)
    ActOn(model.changed) { edit = false }
    if (amount == 0 && report.canTeach) {
        SchoolCover(
            stringResource(R.string.school_language_ask),
            PictureKind.Minutes,
            ground = CoverGround.Language,
            fields = { Amounts(null, enabled = !model.saving) { save(it) } },
            note = { TextButton({ edit = true }, enabled = !model.saving) { Text(stringResource(R.string.school_language_other)) } },
        )
    } else {
        val weekly = pluralStringResource(R.plurals.school_language_weekly, amount, amount)
        val ahead = amount > 0 && report.starts > week.from && week.students.none { it.target > 0 }
        SchoolCover(
            week.done(if (amount > 0) weekly else stringResource(R.string.school_language_none)),
            PictureKind.Minutes,
            ground = CoverGround.Language,
            line = if (ahead) stringResource(R.string.school_language_from, report.starts.label()) else stringResource(R.string.school_language_current),
            art = if (people.isEmpty()) null else { size -> FaceStack(people, size) },
            chip = { if (report.canTeach) OutlinedButton({ edit = true }) { Text(weekly) } },
        ) { CoverButton(stringResource(R.string.school_class_week), onClick = open) }
    }
    if (edit && report.canTeach) {
        val field = rememberTextFieldState((amount.takeIf { it > 0 } ?: 20).toString())
        val all = week.students.map { it.enrollmentId.toString() }
        var picked by rememberSaveable { mutableStateOf(rule?.enrollmentIds.orEmpty().map { it.toString() }.ifEmpty { all }) }
        val value = field.text.toString().toIntOrNull()
        TitledSheet(
            stringResource(R.string.school_language_week),
            onDismiss = { edit = false },
            footer = {
                if (model.failed) Text(stringResource(R.string.school_not_saved), color = MaterialTheme.colorScheme.error)
                CoverButton(stringResource(R.string.school_note_save), enabled = value != null && value in 1..300 && picked.isNotEmpty(), busy = model.saving) {
                    if (value != null) save(value, if (all.toSet() == picked.toSet()) emptyList() else picked.map(UUID::fromString))
                }
                if (amount > 0) TextButton({ save(0) }, enabled = !model.saving) { Text(stringResource(R.string.school_language_stop)) }
            },
        ) {
            Amounts(value) { choice -> field.edit { replace(0, length, choice.toString()) } }
            OutlinedTextField(field, Modifier.fillMaxWidth(), label = stringResource(R.string.school_language_other), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), maxLength = 3)
            val whom = if (all.size == picked.size) stringResource(R.string.school_language_everyone) else pluralStringResource(R.plurals.school_classes_students, picked.size, picked.size)
            QuietDisclosure(whom) {
                FaceGrid {
                    for (person in week.students) {
                        val id = person.enrollmentId.toString()
                        val selected = id in picked
                        FaceTile(
                            person.name.initials, person.name.short, person.name.full, "", selected,
                            if (selected) FaceTone.Solid else FaceTone.Plain, !model.saving,
                            { picked = if (selected) picked - id else picked + id }, personId = person.personId.toString(),
                        )
                    }
                }
            }
            if (rule?.enrollmentIds?.isEmpty() == true) {
                for (own in report.own) {
                    val names = week.students.filter { it.enrollmentId in own.enrollmentIds }.map { it.name.short }
                    if (names.isNotEmpty()) {
                        Text(
                            pluralStringResource(R.plurals.school_language_own, own.minutes.toInt(), formatList(names, currentLocale()), own.minutes),
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }
            }
            if (report.starts > week.from) Text(stringResource(R.string.school_language_from, report.starts.label()))
        }
    } else if (model.failed) Text(stringResource(R.string.school_not_saved), color = MaterialTheme.colorScheme.error)
}

@Composable
private fun Amounts(minutes: Int?, enabled: Boolean = true, pick: (Int) -> Unit) {
    val colors = MaterialTheme.colorScheme
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        for (value in listOf(10, 20, 30)) {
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
                    Text(stringResource(R.string.school_language_minutes), style = MaterialTheme.typography.labelMedium, textAlign = TextAlign.Center)
                }
            }
        }
    }
}

@Composable
internal fun LanguageWeek(page: LanguageWeekPage, store: ClassesStore, navigator: SchoolNavigator) {
    val resource = remember(page.subject) { store.weeks(page.subject) }
    val state by resource.collectShown()
    ResourcePage(page.title, resource, state, onBack = { navigator.back() }) { report ->
        var index by rememberSaveable(page) { mutableIntStateOf(0) }
        val week = if (page.week == null) report.weeks.getOrNull(index) else report.weeks.find { it.from.toString() == page.week }
        if (week == null) {
            Text(stringResource(R.string.school_language_none))
        } else if (page.person == null) {
            PageColumn {
                ThingHead(
                    if (index == 0) stringResource(R.string.school_language_this) else stringResource(R.string.school_language_week_of, week.from.label()),
                    line = week.done(stringResource(R.string.school_language_none)),
                    readout = { Pager(index + 1, report.weeks.size) { index = (index + 1) % report.weeks.size } },
                )
                FaceGrid {
                    for (student in week.students.sortedBy { if (it.target == 0L) 2 else if (it.minutes < it.target) 0 else 1 }) {
                        val id = student.personId.toString()
                        FaceTile(
                            student.name.initials, student.name.short, student.name.full, "",
                            isChecked = student.target > 0 && student.minutes >= student.target,
                            tone = FaceTone.Plain,
                            enabled = true,
                            onPress = { navigator.open(page.copy(person = id, week = week.from.toString())) },
                            personId = id,
                            opens = true,
                            line = stringResource(R.string.school_today_minutes, student.minutes),
                        )
                    }
                }
                if (report.canExport) Download(report)
            }
        } else {
            val person = week.students.firstOrNull { it.personId.toString() == page.person }
            if (person != null) {
                StudentWeek(page, store, person, report, week)
            } else {
                Text(stringResource(R.string.school_student_no_days))
            }
        }
    }
}

@Composable
private fun StudentWeek(page: LanguageWeekPage, store: ClassesStore, student: Learner, report: SeeLanguageWeeksOutput, week: Week) {
    val request = SeeLanguageStudentInput(classSubjectId = UUID.fromString(page.subject), personId = student.personId, courseId = report.courseId)
    val model = viewModel { LanguageChanges(store) }
    var editing by rememberSaveable { mutableStateOf(false) }
    VisitOf(model.visit)
    ActOn(model.changed) { editing = false }
    PageColumn {
        val current = week == report.weeks.firstOrNull()
        val total = when {
            current && student.target > 0 -> pluralStringResource(R.plurals.school_language_week_target, student.target.toInt(), student.minutes, student.target)
            current -> pluralStringResource(R.plurals.school_language_week_time, student.minutes.toInt(), student.minutes)
            student.target > 0 -> pluralStringResource(R.plurals.school_language_past_target, student.target.toInt(), student.minutes, student.target, week.from.label())
            else -> pluralStringResource(R.plurals.school_language_past_time, student.minutes.toInt(), student.minutes, week.from.label())
        }
        val title = stringResource(R.string.school_language_move, student.name.short)
        ThingHead(if (editing) title else student.name.full, line = total)
        if (!editing) {
            val most = student.days.maxOfOrNull { it.seconds }?.coerceAtLeast(60) ?: 60L
            val locale = currentLocale()
            FlowRow(horizontalArrangement = Arrangement.SpaceEvenly, modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                for (day in student.days) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(when {
                            day.seconds == 0L -> "0"
                            day.seconds < 60 -> stringResource(R.string.school_language_less)
                            else -> (day.seconds / 60).toString()
                        }, style = MaterialTheme.typography.labelMedium)
                        Box(Modifier.height(96.dp), contentAlignment = Alignment.BottomCenter) {
                            Box(Modifier.width(22.dp).height(96.dp * day.seconds.toFloat() / most.toFloat()).background(MaterialTheme.colorScheme.tertiary, MaterialTheme.shapes.small))
                        }
                        Text(weekdayNames(locale).short.getValue(day.date.toJavaLocalDate().dayOfWeek), style = MaterialTheme.typography.labelMedium)
                    }
                }
            }
        }
        if (report.canTeach) {
            val placement = remember(request) { store.placement(request) }
            val state by placement.collectShown()
            val scope = rememberCoroutineScope()
            ResourceContent(state, onRetry = { scope.launch { placement.refresh() } }) { place ->
                val at = place.chapters.firstOrNull { it.id == place.chapterId }
                if (editing) {
                    Doors {
                        for (chapter in place.chapters) {
                            Door(chapter.title, picture = chapter.picture, picked = at == chapter, locked = false) {
                                if (at != chapter) model.move(MoveLanguageStudentInput(classSubjectId = request.classSubjectId, courseId = request.courseId, personId = request.personId, chapterId = chapter.id))
                            }
                        }
                    }
                    TextButton({ editing = false }) { Text(stringResource(android.R.string.cancel)) }
                } else if (place.chapters.isNotEmpty()) {
                    SchoolCover(at?.title ?: stringResource(R.string.school_language_practice), PictureKind.Practice, picture = at?.picture, ground = CoverGround.Language) {
                        CoverButton(title, enabled = !model.saving) { editing = true }
                        model.undo?.let { previous ->
                            TextButton({ model.move(previous, back = true) }, enabled = !model.saving) { Text(stringResource(R.string.school_family_undo)) }
                        }
                    }
                }
            }
            if (model.failed) Text(stringResource(R.string.school_not_saved), color = MaterialTheme.colorScheme.error)
        }
    }
}

@Composable
private fun Download(report: SeeLanguageWeeksOutput) {
    val resolver = LocalContext.current.contentResolver
    val scope = rememberCoroutineScope()
    val heading = stringResource(R.string.school_language_student)
    val titles = report.weeks.map { "${it.from} (${stringResource(R.string.school_today_minutes, it.minutes)})" }
    var failed by rememberSaveable { mutableStateOf(false) }
    val download = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { file ->
        if (file == null) return@rememberLauncherForActivityResult
        scope.launch {
            failed = withContext(Dispatchers.IO) {
                try {
                    val stream = resolver.openOutputStream(file) ?: return@withContext true
                    stream.bufferedWriter().use { out ->
                        fun row(cells: List<String>) {
                            out.appendLine(cells.joinToString(",") { cell ->
                                val value = if (cell.trimStart().firstOrNull() in listOf<Char?>('=', '+', '-', '@')) "'$cell" else cell
                                "\"" + value.replace("\"", "\"\"") + "\""
                            })
                        }
                        row(listOf(heading) + titles)
                        val people = report.weeks.flatMap { it.students }.distinctBy { it.personId }
                        for (person in people) {
                            row(listOf(person.name.full) + report.weeks.map { week ->
                                week.students.find { it.personId == person.personId }?.minutes?.toString().orEmpty()
                            })
                        }
                    }
                    false
                } catch (_: IOException) {
                    true
                }
            }
        }
    }
    TextButton({ download.launch("minutes.csv") }) { Text(stringResource(R.string.school_language_download)) }
    if (failed) Text(stringResource(R.string.school_not_saved), color = MaterialTheme.colorScheme.error)
}
