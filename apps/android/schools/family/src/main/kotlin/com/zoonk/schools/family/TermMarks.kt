package com.zoonk.schools.family

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SubjectGlyph
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.schools.api.models.OpenReportOutput
import com.zoonk.schools.api.models.SharedTerm
import com.zoonk.schools.data.isMarked
import com.zoonk.schools.data.passMark
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.ResultText
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.schoolSubject

/** The term these marks are from and, unless one over it said it already, what the place asks to pass. */
@Composable
internal fun TermHeading(
    report: OpenReportOutput,
    term: SharedTerm,
    saysPass: Boolean,
) {
    val scale = report.scale
    val pass = scale?.passMark?.takeIf { saysPass && scale.isMarked }
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        SectionHeader(term.name.readName(currentLocale().language, report.paper.languages), Modifier.weight(1f))
        if (pass != null) {
            Text(
                report.paper.words.passMark,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            ResultText(scale, pass)
        }
    }
}

/** One term's marks, a subject to a row, then [more]. Nothing where a term has no mark for a whole subject. */
@Composable
internal fun TermMarks(
    report: OpenReportOutput,
    term: SharedTerm,
    saysPass: Boolean,
    more: (@Composable () -> Unit)? = null,
) {
    val language = currentLocale().language
    val marked = term.subjects.filter { it.value != null && report.paper.scales[it.gradeKey].isMarked }
    if (marked.isEmpty()) return more?.let { DayRows(listOf(it)) { row -> row() } } ?: Unit
    val rows: List<@Composable () -> Unit> =
        marked.map { subject ->
            {
                ListRow(
                    headline = { Text(subject.name.readName(language, report.paper.languages)) },
                    leading = { SubjectGlyph(schoolSubject(subject.key)) },
                    trailing = { ResultText(report.paper.scales[subject.gradeKey], subject.value) },
                )
            }
        }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        TermHeading(report, term, saysPass)
        DayRows(rows + listOfNotNull(more)) { it() }
    }
}
