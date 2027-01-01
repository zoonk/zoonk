package com.zoonk.schools.family

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.audio.AudioOutput
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.DetailRow
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.MarkScale
import com.zoonk.schools.api.models.OpenReportOutput
import com.zoonk.schools.api.models.SharedPart
import com.zoonk.schools.api.models.SharedSubject
import com.zoonk.schools.api.models.SharedTerm
import com.zoonk.schools.api.models.SharedTest
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.ChildDetails
import com.zoonk.schools.data.share
import com.zoonk.schools.data.show
import com.zoonk.schools.ui.DayDetail
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.DaysAtSchool
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolLine
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.YearResult
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.shown
import com.zoonk.schools.ui.writtenIn
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import java.util.UUID

internal val FAMILY_WIDTH = 640.dp

/** What was said of one subject, in the language it's in now. */
private class Said(
    val words: String,
    val language: String,
)

/** What the teacher wrote, put in the reader's language when it's still the same comment. */
private fun OpenReportOutput.said(
    term: SharedTerm,
    subject: SharedSubject,
): Said? {
    val comment = subject.comment ?: return null
    val told = words.firstOrNull { it.termKey == term.key }
    val line = told?.lines?.firstOrNull { it.subjectKey == subject.key && it.original == comment }
    return if (line != null) Said(line.words, told.writtenIn) else Said(comment, paper.language)
}

/** How a child is doing, for a tired parent to read or hear: the year once it's shared, and the newest term. */
@Composable
fun ReportScreen(
    app: SchoolsContainer,
    childId: UUID,
    child: ListChildrenOutputInner,
    school: WhoAmIOutputSchoolsInner?,
    output: AudioOutput,
    onOpenPaper: (title: String) -> Unit,
    onBack: () -> Unit,
) {
    val resource = app.family.child(childId)
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()

    ResourceScaffold(state, onBack, onRetry = { scope.launch { resource.refresh() } }, onGoHome = onBack) { details ->
        val title = stringResource(R.string.school_family_report, child.name)
        PageScaffold(onBack = onBack, title = { Text(title) }, columnWidth = FAMILY_WIDTH) { padding ->
            Column(
                Modifier
                    .padding(padding)
                    .verticalScroll(rememberBarScrollState())
                    .centeredColumn(FAMILY_WIDTH)
                    .padding(pagePadding()),
                Arrangement.spacedBy(24.dp),
            ) {
                val report = details.report
                if (report == null) {
                    PageTitleRow(title)
                } else {
                    Report(report, title, { SchoolLine(school?.shown, child.className) }, output)
                }
                details.writing?.let { Writing(it, child.languages, output) { workId, name -> app.workFileUrl(workId.toString(), name) } }
                ReportDoors(details, child, onOpenPaper)
            }
        }
    }
}

private const val RECENT_TESTS = 3

private enum class Part { Tests, Earlier, Notes, Days }

@Composable
private fun ReportDoors(
    details: ChildDetails,
    child: ListChildrenOutputInner,
    onOpenPaper: (String) -> Unit,
) {
    var part by rememberSaveable { mutableStateOf<Part?>(null) }
    val report = details.report
    val earlier = report?.terms.orEmpty().drop(1)
    val tests = report?.tests.orEmpty()
    val days = stringResource(R.string.school_student_days)
    val notes = stringResource(R.string.school_student_notes)
    val testName = stringResource(R.string.school_family_tests)
    val previous = stringResource(R.string.school_family_earlier)
    val hasDays =
        details.days.days.any {
            it.state != com.zoonk.schools.api.models.SeeStudentDaysOutputDaysInner.State.AHEAD &&
                it.state != com.zoonk.schools.api.models.SeeStudentDaysOutputDaysInner.State.NOT_TAKEN
        }
    val hasReport = !report?.terms.isNullOrEmpty()
    if (!hasReport) {
        if (hasDays) DaysAtSchool(details.days)
        if (tests.isNotEmpty()) {
            var all by rememberSaveable { mutableStateOf(false) }
            val shown = if (all) tests else tests.take(RECENT_TESTS)
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SectionHeader(testName)
                DayRows(shown) { SharedTestRow(it) }
                if (tests.size > shown.size) {
                    TextButton(onClick = { all = true }, edge = ButtonEdge.Start) {
                        Text(stringResource(R.string.school_look_more, tests.size - shown.size))
                    }
                }
            }
        }
        if (report == null && !hasDays && details.notes.isEmpty() && details.writing == null) {
            Text(stringResource(R.string.school_nothing_yet))
        }
        if (details.notes.isEmpty()) return
    }
    Doors {
        if (hasReport && tests.isNotEmpty()) Door(testName, PictureKind.Test) { part = Part.Tests }
        if (details.notes.isNotEmpty()) Door(notes, PictureKind.Notes) { part = Part.Notes }
        if (hasReport && hasDays) Door(days, PictureKind.Plan) { part = Part.Days }
        if (report != null && report.terms.isNotEmpty()) {
            val paper = report.paper.words.reportCard
            Door(paper, PictureKind.ReportCard) { onOpenPaper(paper) }
        }
        if (earlier.isNotEmpty()) Door(previous, PictureKind.Grades) { part = Part.Earlier }
    }
    val close = { part = null }
    when (part) {
        Part.Days -> ReadSheet(days, close) { DaysAtSchool(details.days) }
        Part.Notes -> ReadSheet(notes, close) { Notes(details.notes, child.today.day.toJavaLocalDate()) }
        Part.Tests -> ReadSheet(testName, close) { DayRows(tests) { SharedTestRow(it) } }
        Part.Earlier -> if (report != null) ReadSheet(previous, close) { earlier.forEach { TermMarks(report, it, saysPass = false) } }
        null -> Unit
    }
}

@Composable
private fun Report(
    report: OpenReportOutput,
    title: String,
    from: @Composable () -> Unit,
    output: AudioOutput,
) {
    val language = currentLocale().language
    val term = report.terms.firstOrNull()
    val heard = term?.subjects.orEmpty().mapNotNull { report.said(term!!, it) }

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        PageTitleRow(title, verticalAlignment = Alignment.CenterVertically) {
            heard.firstOrNull()?.let { first -> ReadAloudButton(output, first.language, heard.map { it.words }) }
        }
        from()
    }
    YearResult(report.paper, report.scale) { subject, year ->
        ListRow(
            headline = { Text(subject.name.readName(language, report.paper.languages)) },
            leading = { SubjectPicture(subject.key, 48.dp, report.paper.languages) },
            meta = { report.scale?.show(year, currentLocale())?.let { MarkText(it.text) } },
        )
    }
    if (term != null) {
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            TermHeading(report, term, saysPass = true)
            Column(verticalArrangement = Arrangement.spacedBy(28.dp)) {
                term.subjects.forEach { SubjectReport(report, it, report.said(term, it)) }
            }
        }
    }
    report.atHome?.let { home ->
        QuestionPanel(needed = false) {
            val label = stringResource(R.string.school_family_at_home)
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(Modifier.semantics { contentDescription = label }) { KindPicture(PictureKind.Home, 56.dp) }
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(home.`do`, style = MaterialTheme.typography.bodyLarge.writtenIn(home.language))
                    Text(home.ask, style = MaterialTheme.typography.titleMedium.writtenIn(home.language))
                }
            }
        }
    }
}

/** How a test went, and a press away what they got of each skill it asked. */
@Composable
private fun SharedTestRow(test: SharedTest) {
    val locale = currentLocale()
    var isOpen by rememberSaveable(test.assignmentId) { mutableStateOf(false) }
    val hasSkills = test.skills.any { it.skill != null }
    Column {
        ListRow(
            headline = { Text(test.title) },
            onClick = if (hasSkills) ({ isOpen = !isOpen }) else null,
            expanded = if (hasSkills) isOpen else null,
            meta = {
                DayDetail(
                    stringResource(R.string.school_family_points, formatNumber(test.points, locale), formatNumber(test.outOf, locale)),
                )
            },
        )
        if (isOpen) {
            Column(Modifier.padding(start = 32.dp, end = 16.dp, bottom = 12.dp)) {
                test.skills.forEach { got ->
                    DetailRow(
                        got.skill?.name ?: stringResource(R.string.school_result_other_questions),
                        "${formatNumber(got.points, locale)}/${formatNumber(got.outOf, locale)}",
                        mono = true,
                        divided = false,
                    )
                }
            }
        }
    }
}

@Composable
private fun MarkText(words: String) {
    Text(words, color = MaterialTheme.colorScheme.onSurface, style = MaterialTheme.typography.titleSmall.withTabularFigures())
}

@Composable
private fun SubjectReport(
    report: OpenReportOutput,
    subject: SharedSubject,
    said: Said?,
) {
    val locale = currentLocale()
    val scale: MarkScale? = report.paper.scales[subject.gradeKey]
    val value = subject.value
    val mark = value?.let { scale?.show(it, locale) }
    val share = value?.let { scale?.share(it) }
    // Each skill and habit has a level of its own, which no result says.
    val levels = subject.parts.filter { it.weight == 0.0 && it.cell.value != null }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        said?.let { TeachersWords(it.words, it.language) }
        share?.let { Meter(it.coerceIn(0f, 1f), height = 8.dp) }
        SubjectName(subject.name.readName(locale.language, report.paper.languages), subject.key) {
            mark?.let { MarkText(it.text) }
        }
        levels.forEach { part ->
            val on =
                if (part.kind == SharedPart.Kind.HABIT) {
                    report.paper.habitScales[subject.gradeKey]
                } else {
                    scale
                }
            val level = part.cell.value?.let { on?.show(it, locale) }
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Text(part.title, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                level?.let { MarkText(it.text) }
            }
        }
    }
}
