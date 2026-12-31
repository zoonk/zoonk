package com.zoonk.android.feature.goalcontent

import android.icu.text.ListFormatter
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.stages.optionalStudyLabel
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.QuietDisclosure
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SectionLabel
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatProgressShare
import com.zoonk.android.ui.theme.balanced
import com.zoonk.android.ui.theme.layoutEnd
import com.zoonk.api.models.ExamChoice
import com.zoonk.api.models.PathSyllabus
import com.zoonk.api.models.PathSyllabusCourseWeights
import com.zoonk.api.models.PathSyllabusSubject

/**
 * The Plan's structure (main's `SyllabusSection`): an exam's subjects or the plan's modules, grouped
 * as the notice groups them, each with its progress and opening its page through [onOpenSubject]
 * with the subject's key. Show it only when [hasSubjectPages]. Its words start a row's inset in, so a column
 * bleeds it by `LIST_ITEM_INSET`: only a highlighted row's fill reaches past the column's edge.
 */
@Composable
fun PlanSyllabusSection(
    syllabus: PathSyllabus,
    onOpenSubject: (String) -> Unit,
    modifier: Modifier = Modifier,
    choices: List<ExamChoice> = emptyList(),
) {
    val pending = choices.filter { it.subjects.isEmpty() && it.section != null }.groupBy { it.section }
    val groups =
        groupSubjects(syllabus.subjects, modules = syllabus.kind == PathSyllabus.Kind.MODULES, pending = pending.keys.filterNotNull())
    val exam = syllabus.isExam
    val heaviest = if (syllabus.worthKnown == true) syllabus.subjects.maxOfOrNull { it.displayWeight?.share ?: 0.0 } else null
    val extraLabel = optionalStudyLabel(syllabus.hasNotice == true, syllabus.examDocument)

    BoxWithConstraints(modifier.fillMaxWidth()) {
        val stackNote = LocalDensity.current.fontScale > 1.3f && maxWidth < 512.dp
        val questions =
            maxWidth >= QUESTIONS_FROM && !stackNote &&
                syllabus.subjects.any { (it.questions ?: 0) > 0 } &&
                syllabus.subjects.all { it.writtenPart != null || (it.questions ?: 0) > 0 }
        val barWidth = (maxWidth * BAR_SHARE).coerceIn(BAR_MIN, BAR_MAX)
        val wide = maxWidth >= QUESTIONS_FROM

        Column {
            if (exam) {
                // An exam's bar is one fill, which needs no key.
                val title = if (heaviest != null) R.string.goalcontent_subjects_worth else R.string.goalcontent_subjects
                SectionHeader(stringResource(title), Modifier.padding(horizontal = PAGE_PADDING))
                SharedExamsNote(syllabus.sharedExams, Modifier.padding(top = 8.dp))
            } else {
                SectionHeader(stringResource(R.string.goalcontent_modules), Modifier.padding(horizontal = PAGE_PADDING)) {
                    CoverageLegend()
                }
            }

            groups.forEach { group ->
                val name = if (group.extra) extraLabel else group.name
                if (name != null) SectionLabel(name, Modifier.padding(start = PAGE_PADDING, end = PAGE_PADDING, top = 16.dp, bottom = 4.dp))
                group.subjects.forEachIndexed { index, subject ->
                    if (index > 0) ListDivider()
                    SubjectRow(
                        subject = subject,
                        heaviest = heaviest,
                        alsoIn = alsoInLine(syllabus.sharedExams, subject.sharedWith),
                        questions = questions,
                        wide = wide,
                        stackNote = stackNote,
                        barWidth = barWidth,
                        module = !exam,
                        onClick = { onOpenSubject(subject.key) },
                    )
                }
                pending[group.name].orEmpty().forEach { choice ->
                    Row(
                        Modifier.fillMaxWidth().padding(horizontal = PAGE_PADDING, vertical = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(choice.group, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
                        Icon(
                            painterResource(R.drawable.ic_circle_dashed),
                            contentDescription = null,
                            modifier = Modifier.size(16.dp),
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(
                            stringResource(R.string.plan_exam_choice_not_set),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                }
            }

            // Main's quiet "Sources": where the question counts and the course's weights come from, for who wants to check.
            if (syllabus.questionsSource != null || syllabus.courseWeights?.source != null) {
                QuietDisclosure(stringResource(R.string.plan_sources), Modifier.padding(horizontal = PAGE_PADDING)) {
                    Column(Modifier.bleed(PAGE_PADDING).padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        QuestionsSourceNote(syllabus)
                        CourseWeightsNote(syllabus.subjects, syllabus.courseWeights)
                    }
                }
            }
        }
    }
}

/** [heaviest] is the largest share of the exam a subject has, once the exam says what each is worth. */
@Composable
private fun SubjectRow(
    subject: PathSyllabusSubject,
    heaviest: Double?,
    alsoIn: String?,
    questions: Boolean,
    wide: Boolean,
    stackNote: Boolean,
    barWidth: Dp,
    module: Boolean,
    onClick: () -> Unit,
) {
    val notPlanned = subject.notPlannedReason != null
    val worth = subject.displayWeight?.takeIf { heaviest != null && it.percent > 0 }
    val length = if (worth != null && heaviest != null && !notPlanned) (worth.share / heaviest).toFloat() else null
    // Optional study's count says its progress where a bar goes; a share or a bar would sit under Preparation, which the exam doesn't measure for it.
    val unmeasured = !module && subject.preparation == null && !subject.isExtra && length == null
    val bar = if (notPlanned || subject.isExtra || unmeasured || length != null) null else subject.bar
    val share = bar?.share ?: subject.preparation
    val locale = currentLocale()
    val progressText = share?.takeUnless { subject.isExtra || length != null }?.let { formatProgressShare(it, locale) }
    val questionCount = subject.questions?.takeIf { it > 0 }?.toInt()

    val name: @Composable (Modifier) -> Unit = { nameModifier ->
        Column(nameModifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = subject.shortName,
                    modifier = Modifier.weight(1f, fill = false).alignByBaseline(),
                    color = if (notPlanned) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                )
                if (worth != null) {
                    Text(
                        text = formatProgressShare(worth.percent / 100.0, locale),
                        modifier = Modifier.alignByBaseline(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = factsStyle(),
                        maxLines = 1,
                    )
                }
            }
            if (alsoIn != null) {
                Text(alsoIn, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
    val note =
        when {
            subject.notPlannedReason == PathSyllabusSubject.NotPlannedReason.SKIPPED -> stringResource(R.string.plan_outside_skipped_base)
            notPlanned -> planOutsideReason(subject.notPlannedReason?.value, module)
            subject.isExtra -> lessonsDoneText(subject)
            unmeasured -> stringResource(R.string.essay_not_measured)
            else -> null
        }

    ListRow(
        headline = {
            Row(horizontalArrangement = Arrangement.spacedBy(COLUMN_GAP), verticalAlignment = Alignment.CenterVertically) {
                name(Modifier.weight(1f))
                if (questions) {
                    Text(
                        text = questionCount?.let { pluralStringResource(R.plurals.goalcontent_question_count, it, it) }.orEmpty(),
                        modifier = Modifier.width(QUESTIONS_WIDTH),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = factsStyle(),
                        textAlign = layoutEnd(),
                        maxLines = 1,
                    )
                }
                if (length != null) {
                    WorthBar(length, subject.preparation ?: 0.0, Modifier.width(barWidth))
                } else if (bar != null) {
                    CoverageBar(studied = bar.studied, known = bar.known, modifier = Modifier.width(barWidth))
                } else if (note != null && !stackNote) {
                    val space = if (progressText == null) SHARE_WIDTH + 12.dp else 0.dp
                    Text(
                        note,
                        if (questions) {
                            Modifier.widthIn(min = barWidth + space, max = barWidth + space + 48.dp)
                        } else {
                            Modifier.upToHalf()
                        },
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = if (wide) null else layoutEnd(),
                        style = MaterialTheme.typography.bodySmall.balanced(),
                    )
                }
            }
        },
        onClick = onClick,
        supporting = if (note != null && stackNote) ({ Text(note, style = LocalTextStyle.current.balanced()) }) else null,
        meta =
            progressText?.let {
                {
                    Text(
                        text = it,
                        modifier = Modifier.widthIn(min = SHARE_WIDTH),
                        color = if (notPlanned) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                        style = factsStyle(),
                        textAlign = layoutEnd(),
                    )
                }
            },
    )
}

/** As long as what the subject is worth beside the heaviest one, and blue as far as the learner is ready in it. */
@Composable
private fun WorthBar(
    length: Float,
    preparation: Double,
    modifier: Modifier,
) {
    val spoken = stringResource(R.string.goalcontent_subject_preparation, formatProgressShare(preparation, currentLocale()))

    Box(modifier.semantics { contentDescription = spoken }) {
        CoverageBar(studied = preparation, modifier = Modifier.widthIn(min = WORTH_MIN).fillMaxWidth(length))
    }
}

/** Main's `fit-content(50%)`: a note takes the room it needs, up to half the row. */
private fun Modifier.upToHalf(): Modifier =
    layout { measurable, constraints ->
        val placeable = measurable.measure(constraints.copy(maxWidth = constraints.maxWidth / 2))
        layout(placeable.width, placeable.height) { placeable.place(0, 0) }
    }

/** Optional study isn't on the exam, so its row counts the lessons done instead of a readiness share. */
@Composable
private fun lessonsDoneText(subject: PathSyllabusSubject): String {
    val total = subject.lessonsTotal.toInt()
    return pluralStringResource(R.plurals.plan_lessons_of, total, subject.lessonsDone.toInt(), total)
}

@Composable
private fun QuestionsSourceNote(syllabus: PathSyllabus) {
    val source = syllabus.questionsSource ?: return
    SectionNote(questionsSource(source.edition, source.url))
}

/** How the learner's course weighs the exam's parts, which the plan's time follows. */
@Composable
private fun CourseWeightsNote(
    subjects: List<PathSyllabusSubject>,
    weights: PathSyllabusCourseWeights?,
) {
    val source = weights?.source ?: return
    val publisher = sourceHost(source.url)
    val lightest = weights.subjects.minOfOrNull { it.weight } ?: return
    val heavier =
        weights.subjects
            .filter { it.weight > lightest }
            .map { part -> subjects.firstOrNull { it.name == part.name }?.shortName ?: part.name }

    val text =
        if (heavier.isEmpty()) {
            stringResource(R.string.goalcontent_course_weights_even, weights.course, weights.institution, publisher)
        } else {
            val parts = ListFormatter.getInstance(currentLocale()).format(heavier)
            stringResource(R.string.goalcontent_course_weights_heavier, weights.course, weights.institution, parts, publisher)
        }

    SectionNote(linked(text, publisher, source.url))
}

/** Main's container width for the question count's own column, 42rem. */
private val QUESTIONS_FROM = 672.dp

private const val BAR_SHARE = 0.3f

private val BAR_MIN = 80.dp

private val BAR_MAX = 224.dp

private val QUESTIONS_WIDTH = 104.dp

private val SHARE_WIDTH = 40.dp

/** The lightest subject still shows a bar. */
private val WORTH_MIN = 6.dp

private val COLUMN_GAP = 14.dp

/** Why a row isn't in the plan; one the learner took out names it as its list does, a [module] or a subject. */
@Composable
internal fun planOutsideReason(
    reason: String?,
    module: Boolean,
): String =
    stringResource(
        when (reason) {
            "skipped" -> if (module) R.string.plan_outside_skipped_module else R.string.plan_outside_skipped
            "known" -> R.string.plan_skipped_known
            "pastBasics" -> R.string.plan_outside_past_basics
            "skippedBase" -> R.string.plan_outside_skipped_base
            "missing" -> R.string.plan_outside_not_ready
            else -> R.string.plan_not_in_your_plan
        },
    )
