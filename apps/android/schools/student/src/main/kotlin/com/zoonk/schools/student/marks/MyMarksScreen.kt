package com.zoonk.schools.student.marks

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SubjectGlyph
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.ResourceContent
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.schools.R
import com.zoonk.schools.api.models.MarkCell
import com.zoonk.schools.api.models.MarkScale
import com.zoonk.schools.api.models.SeeSharedMarksOutput
import com.zoonk.schools.api.models.SharedPart
import com.zoonk.schools.api.models.SharedSubject
import com.zoonk.schools.api.models.SharedTest
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.OwnMarks
import com.zoonk.schools.data.StudentStore
import com.zoonk.schools.data.isMarked
import com.zoonk.schools.data.show
import com.zoonk.schools.navigation.OwnMarksPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.TestResultPage
import com.zoonk.schools.student.study.ReadPage
import com.zoonk.schools.ui.DayDetail
import com.zoonk.schools.ui.DaySection
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.TopCard
import com.zoonk.schools.ui.YearResult
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.schoolSubject
import kotlinx.coroutines.launch

/** A student's own marks, once their teacher shared them: the newest test, then each term by subject. */
@Composable
internal fun MyMarksScreen(
    page: OwnMarksPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    ReadPage(page.name, app.students.marks, onBack = { navigator.back() }) { Marks(it, navigator) }
}

/** The same page in the app's bar, for a student with no lessons and so no subjects to open it from. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MarksPlace(
    store: StudentStore,
    navigator: SchoolNavigator,
) {
    val state by store.marks.collectShown()
    val isRefreshing by store.marks.isRefreshing.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val refresh: () -> Unit = { scope.launch { store.marks.refresh() } }

    TabRootScaffold { bars ->
        PullToRefreshBox(isRefreshing && state is LoadState.Loaded, refresh, Modifier.padding(bars).fillMaxSize()) {
            ResourceContent(state, onRetry = refresh) { marks ->
                PageColumn {
                    PageTitleRow(stringResource(R.string.school_place_marks))
                    Marks(marks, navigator)
                }
            }
        }
    }
}

@Composable
private fun Marks(
    marks: OwnMarks,
    navigator: SchoolNavigator,
) {
    val shared = marks.shared
    if (shared == null) {
        Text(
            stringResource(R.string.school_marks_none),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyLarge,
        )
    } else {
        Shared(shared, navigator)
    }
}

/** The subject whose sheet is open, by its term. */
@Composable
private fun Shared(
    marks: SeeSharedMarksOutput,
    navigator: SchoolNavigator,
) {
    val language = currentLocale().language
    var openedKey by rememberSaveable { mutableStateOf<String?>(null) }
    val say = { name: Map<String, String> -> name.readName(language, marks.paper.languages) }

    Year(marks, say)
    marks.tests.firstOrNull()?.let { NewestTest(it, navigator) }
    marks.terms.forEach { term ->
        DaySection(say(term.name), term.subjects) { subject ->
            val key = "${term.key}:${subject.id}"
            val scale = marks.scaleOf(subject)
            ListRow(
                headline = { Text(say(subject.name)) },
                onClick = { openedKey = key },
                leading = { SubjectGlyph(schoolSubject(subject.key)) },
                trailing = if (scale.isMarked && !subject.hasOwnLevels) ({ ResultText(scale, subject.value) }) else null,
                chevron = true,
            )
            if (openedKey == key) SubjectSheet(marks, subject, say(subject.name), say(term.name)) { openedKey = null }
        }
    }
    DaySection(stringResource(R.string.school_marks_tests), marks.tests.drop(1)) { test ->
        ListRow(
            headline = { Text(test.title) },
            onClick = { navigator.open(TestResultPage(test.assignmentId, test.title)) },
            leading = { SubjectGlyph(schoolSubject(test.subjectKey)) },
            trailing = { DayDetail(pointsOf(test.points, test.outOf)) },
            chevron = true,
        )
    }
}

/** Each skill has its level, and nothing is made of them. */
private val SharedSubject.hasOwnLevels get() = value == null && parts.any { it.weight == 0.0 }

/** The grade a term was earned in says what its marks are out of, whatever grade they're in now. */
private fun SeeSharedMarksOutput.scaleOf(
    subject: SharedSubject,
    kind: SharedPart.Kind = SharedPart.Kind.BY_HAND,
): MarkScale? = (if (kind == SharedPart.Kind.HABIT) paper.habitScales else paper.scales)[subject.gradeKey]

@Composable
internal fun pointsOf(
    points: Double,
    outOf: Double,
): String {
    val locale = currentLocale()
    return stringResource(R.string.school_marks_points, formatNumber(points, locale), formatNumber(outOf, locale))
}

/** The newest test, which is what a student came to see. */
@Composable
private fun NewestTest(
    test: SharedTest,
    navigator: SchoolNavigator,
) {
    TopCard {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.Bottom) {
            Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
                Readout(pointsOf(test.points, test.outOf), style = MaterialTheme.typography.headlineLarge)
                Text(test.title, style = MaterialTheme.typography.titleMedium)
            }
            OutlinedButton(onClick = { navigator.open(TestResultPage(test.assignmentId, test.title)) }) {
                Text(stringResource(R.string.school_marks_see_why))
            }
        }
    }
}

/** A result, with the letter that stands for its number where the place has them. */
@Composable
private fun ResultText(
    scale: MarkScale?,
    value: Double?,
) {
    val mark = value?.let { scale?.show(it, currentLocale()) }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        val number = mark?.number
        val label = mark?.label
        val strong = MaterialTheme.typography.titleSmall.withTabularFigures()
        if (number != null && label != null) {
            Text(
                number,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
            )
            Text(label, style = strong)
        } else {
            Text(number ?: label ?: "–", style = strong)
        }
    }
}

/** How their year ended, once the school shared it: the word for it, and what each subject added up to. */
@Composable
private fun Year(
    marks: SeeSharedMarksOutput,
    say: (Map<String, String>) -> String,
) {
    if (marks.isYearForTeacher) {
        // In place of a young student's year, when it's news their teacher gives them.
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            SectionHeader(marks.paper.words.year)
            Text(stringResource(R.string.school_marks_teacher_will_talk), style = MaterialTheme.typography.titleMedium)
        }
        return
    }
    YearResult(marks.paper, marks.scale) { subject, year ->
        ListRow(
            headline = { Text(say(subject.name)) },
            leading = { SubjectGlyph(schoolSubject(subject.key)) },
            trailing = { ResultText(marks.scale, year) },
        )
    }
}

/** Everything a result is made of: each mark, how much it counts when they don't all count the same, and what they add up to. */
@Composable
private fun SubjectSheet(
    marks: SeeSharedMarksOutput,
    subject: SharedSubject,
    name: String,
    termName: String,
    onClose: () -> Unit,
) {
    val locale = currentLocale()
    val scale = marks.scaleOf(subject)
    val counted = subject.parts.filter { it.weight > 0 }
    val isEven = counted.distinctBy { it.weight }.size <= 1
    TitledSheet(name, onClose, line = termName) {
        subject.comment?.let { Text(it, style = MaterialTheme.typography.bodyLarge) }
        if (!scale.isMarked && subject.parts.isEmpty()) return@TitledSheet
        Column {
            subject.parts.forEachIndexed { index, part ->
                if (index > 0) HorizontalDivider()
                val cell = part.cell
                PartRow(part.title) {
                    if (!isEven &&
                        part.weight > 0
                    ) {
                        DayDetail(stringResource(R.string.school_marks_times, formatNumber(part.weight, locale)))
                    }
                    cell.from?.let { DayDetail(pointsOf(it.points, it.outOf)) }
                    if (cell.state == MarkCell.State.EXCUSED) {
                        Text(stringResource(R.string.school_marks_excused), style = MaterialTheme.typography.bodyMedium)
                    } else {
                        val mark = cell.value?.let { marks.scaleOf(subject, part.kind)?.show(it, locale) }
                        Text(mark?.number ?: mark?.label ?: "–", style = MaterialTheme.typography.bodyLarge.withTabularFigures())
                    }
                }
            }
            if (counted.isNotEmpty() || subject.parts.isEmpty()) {
                if (subject.parts.isNotEmpty()) HorizontalDivider()
                PartRow(stringResource(R.string.school_marks_average), isStrong = true) { ResultText(scale, subject.value) }
            }
        }
    }
}

@Composable
private fun PartRow(
    title: String,
    isStrong: Boolean = false,
    end: @Composable RowScope.() -> Unit,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 52.dp)
            .padding(vertical = 8.dp)
            .semantics(mergeDescendants = true) {},
        Arrangement.spacedBy(12.dp),
        Alignment.CenterVertically,
    ) {
        val style = if (isStrong) MaterialTheme.typography.titleSmall else MaterialTheme.typography.bodyLarge
        Text(title, Modifier.weight(1f), style = style)
        end()
    }
}
