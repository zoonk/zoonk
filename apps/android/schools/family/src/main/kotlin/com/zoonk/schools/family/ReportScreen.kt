package com.zoonk.schools.family

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.audio.AudioOutput
import com.zoonk.android.ui.components.DetailRow
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SubjectGlyph
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dividedRows
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.schools.R
import com.zoonk.schools.api.models.MarkScale
import com.zoonk.schools.api.models.OpenReportOutput
import com.zoonk.schools.api.models.PaperFactsStudentsInner
import com.zoonk.schools.api.models.SeeGradesOutputStudentsInnerTermsValueFromBeforeInner
import com.zoonk.schools.api.models.SharedSubject
import com.zoonk.schools.api.models.SharedTerm
import com.zoonk.schools.data.FamilyStore
import com.zoonk.schools.data.share
import com.zoonk.schools.data.show
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.schoolSubject
import com.zoonk.schools.ui.writtenIn
import kotlinx.coroutines.launch
import java.util.UUID
import com.zoonk.android.R as ZoonkR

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
    store: FamilyStore,
    childId: UUID,
    childName: String,
    output: AudioOutput,
    onOpenPaper: (title: String) -> Unit,
    onBack: () -> Unit,
) {
    val resource = store.child(childId)
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()

    ResourceScaffold(state, onBack, onRetry = { scope.launch { resource.refresh() } }, onGoHome = onBack) { child ->
        val title = stringResource(R.string.school_family_report, childName)
        PageScaffold(onBack = onBack, title = { Text(title) }, columnWidth = FAMILY_WIDTH) { padding ->
            val report = child.report
            if (report == null) {
                NotFoundMessage(onBack, Modifier.padding(padding))
            } else {
                Column(
                    Modifier
                        .padding(padding)
                        .verticalScroll(rememberBarScrollState())
                        .centeredColumn(FAMILY_WIDTH)
                        .padding(pagePadding()),
                    Arrangement.spacedBy(36.dp),
                ) { Report(report, title, output, onOpenPaper) }
            }
        }
    }
}

@Composable
private fun Report(
    report: OpenReportOutput,
    title: String,
    output: AudioOutput,
    onOpenPaper: (title: String) -> Unit,
) {
    val language = currentLocale().language
    val term = report.terms.firstOrNull()
    val student = report.paper.students.firstOrNull()
    val heard = term?.subjects.orEmpty().mapNotNull { report.said(term!!, it) }

    PageTitleRow(title, verticalAlignment = Alignment.CenterVertically) {
        heard.firstOrNull()?.let { first -> ReadAloudButton(output, first.language, heard.map { it.words }) }
    }
    student?.let { Year(report, it) }
    if (term != null) {
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            if (student?.saysYear == true) SectionHeader(term.name.readName(language, report.paper.languages))
            Column(verticalArrangement = Arrangement.spacedBy(28.dp)) {
                term.subjects.forEach { SubjectReport(report, it, report.said(term, it)) }
            }
        }
    }
    report.atHome?.let { home ->
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            SectionHeader(stringResource(R.string.school_family_at_home))
            Text(home.`do`, style = MaterialTheme.typography.bodyLarge.writtenIn(home.language))
            Text(home.ask, style = MaterialTheme.typography.titleMedium.writtenIn(home.language))
        }
    }
    if (report.tests.isNotEmpty()) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            SectionHeader(stringResource(R.string.school_family_tests))
            val locale = currentLocale()
            report.tests.forEachIndexed { index, test ->
                DetailRow(
                    test.title,
                    stringResource(R.string.school_family_points, formatNumber(test.points, locale), formatNumber(test.outOf, locale)),
                    mono = true,
                    divided = index > 0,
                )
            }
        }
    }
    if (term != null) {
        // What the school calls it, in the school's language.
        val paper = report.paper.words.reportCard
        ListRow(
            headline = { Text(paper) },
            modifier = Modifier.bleed(16.dp),
            onClick = { onOpenPaper(paper) },
            leading = { MarkIcon(ZoonkR.drawable.ic_description, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
        )
    }
}

private val PaperFactsStudentsInner.saysYear get() = outcome != null || subjects.any { it.year != null }

/** How the year ended, once the school shared it: the word for it, and what each subject added up to. */
@Composable
private fun Year(
    report: OpenReportOutput,
    student: PaperFactsStudentsInner,
) {
    val words = report.paper.words
    val language = currentLocale().language
    val ended =
        when (student.outcome) {
            PaperFactsStudentsInner.Outcome.FAILED -> words.stays

            PaperFactsStudentsInner.Outcome.PASSED -> words.passed

            PaperFactsStudentsInner.Outcome.PASSED_BY_COUNCIL -> words.passedByCouncil

            PaperFactsStudentsInner.Outcome.PLAN -> words.plan

            PaperFactsStudentsInner.Outcome.RECOVERY -> words.recovery

            // Only credits count there, or this build has no word for it.
            PaperFactsStudentsInner.Outcome.CREDITS, PaperFactsStudentsInner.Outcome.UNKNOWN_DEFAULT_OPEN_API, null -> null
        }
    val marked =
        report.paper.subjects.mapNotNull { subject ->
            student.subjects
                .firstOrNull { it.id == subject.id }
                ?.year
                ?.let { year -> report.scale?.show(year, currentLocale()) }
                ?.let { subject to it.text }
        }
    if (ended == null && marked.isEmpty()) return

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(words.year)
        ended?.let { Text(it, style = MaterialTheme.typography.titleMedium) }
        Column(Modifier.bleed(16.dp).dividedRows()) {
            marked.forEachIndexed { index, (subject, mark) ->
                if (index > 0) ListDivider()
                ListRow(
                    headline = { Text(subject.name.readName(language, report.paper.languages)) },
                    leading = { SubjectGlyph(schoolSubject(subject.key)) },
                    meta = { MarkText(mark) },
                )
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
                if (part.kind == SeeGradesOutputStudentsInnerTermsValueFromBeforeInner.Kind.HABIT) {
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
