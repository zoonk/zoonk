package com.zoonk.android.feature.goalcontent

import android.icu.text.ListFormatter
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.plan.optionalStudyLabel
import com.zoonk.android.feature.writing.writtenTaskFacts
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.QuietDisclosure
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SectionLabel
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatProgressShare
import com.zoonk.android.ui.theme.layoutEnd
import com.zoonk.api.models.ExamChoice
import com.zoonk.api.models.PathSyllabus
import com.zoonk.api.models.PathSyllabusCourseWeights
import com.zoonk.api.models.PathSyllabusSubject
import com.zoonk.api.models.WrittenTaskFact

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
    val extraLabel = optionalStudyLabel(syllabus.hasNotice == true, syllabus.examDocument)

    BoxWithConstraints(modifier.fillMaxWidth()) {
        val stackNote = LocalDensity.current.fontScale > 1.3f && maxWidth < 512.dp
        val questions =
            maxWidth >= QUESTIONS_FROM && !stackNote &&
                syllabus.subjects.any { (it.questions ?: 0) > 0 } &&
                syllabus.subjects.all { it.writtenPart != null || (it.questions ?: 0) > 0 }
        val barWidth = (maxWidth * BAR_SHARE).coerceIn(BAR_MIN, BAR_MAX)

        Column {
            if (exam) {
                // An exam's bar is one fill, which needs no key.
                SectionHeader(stringResource(R.string.goalcontent_subjects), Modifier.padding(horizontal = PAGE_PADDING))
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
                        alsoIn = alsoInLine(syllabus.sharedExams, subject.sharedWith),
                        tasks = writtenSubject(syllabus.writtenPractice, subject)?.tasks,
                        questions = questions,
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

@Composable
private fun SubjectRow(
    subject: PathSyllabusSubject,
    alsoIn: String?,
    tasks: List<WrittenTaskFact>?,
    questions: Boolean,
    stackNote: Boolean,
    barWidth: Dp,
    module: Boolean,
    onClick: () -> Unit,
) {
    val notPlanned = subject.notPlannedReason != null
    // Optional study's count says its progress where a bar goes; a share or a bar would sit under Preparation, which the exam doesn't measure for it.
    val unmeasured = !module && subject.preparation == null && !subject.isExtra
    val bar = if (notPlanned || subject.isExtra || unmeasured) null else subject.bar
    val share = bar?.share ?: subject.preparation
    val locale = currentLocale()
    val progressText = share?.takeUnless { subject.isExtra }?.let { formatProgressShare(it, locale) }
    val questionCount = subject.questions?.takeIf { it > 0 }?.toInt()

    val name: @Composable (Modifier) -> Unit = { nameModifier ->
        Column(nameModifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = subject.shortName,
                color = if (notPlanned) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
            )
            if (subject.questions == null && !tasks.isNullOrEmpty()) {
                Text(
                    writtenTaskFacts(tasks, locale).joinToString(" · "),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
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
                if (bar != null) {
                    CoverageBar(studied = bar.studied, known = bar.known, modifier = Modifier.width(barWidth))
                } else if (note != null && !stackNote) {
                    val space = if (progressText == null) SHARE_WIDTH + 12.dp else 0.dp
                    Text(
                        note,
                        if (questions) {
                            Modifier.widthIn(min = barWidth + space, max = barWidth + space + 48.dp)
                        } else {
                            Modifier.widthIn(
                                max =
                                    barWidth + 24.dp,
                            )
                        },
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        },
        onClick = onClick,
        supporting = if (note != null && stackNote) ({ Text(note) }) else null,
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

/** Optional study isn't on the exam, so its row counts the lessons done instead of a readiness share. */
@Composable
private fun lessonsDoneText(subject: PathSyllabusSubject): String {
    val total = subject.lessonsTotal.toInt()
    return pluralStringResource(R.plurals.plan_lessons_of, total, subject.lessonsDone.toInt(), total)
}

@Composable
private fun QuestionsSourceNote(
    syllabus: PathSyllabus,
    modifier: Modifier = Modifier,
) {
    val source = syllabus.questionsSource ?: return
    SectionNote(questionsSource(source.edition, source.url), modifier)
}

/** Main's `QuestionsSourceText`: where an exam's questions per subject were counted, its site a link. */
@Composable
fun questionsSource(
    edition: String?,
    url: String,
): AnnotatedString {
    val publisher = sourceHost(url)
    val sentence =
        if (edition != null) {
            stringResource(R.string.goalcontent_questions_source_edition, edition, publisher)
        } else {
            stringResource(R.string.goalcontent_questions_source_latest, publisher)
        }

    return annotate(sentence, publisher to LinkTarget(url))
}

/** How the learner's course weighs the exam's parts, which the plan's time follows. */
@Composable
private fun CourseWeightsNote(
    subjects: List<PathSyllabusSubject>,
    weights: PathSyllabusCourseWeights?,
    modifier: Modifier = Modifier,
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

    SectionNote(annotate(text, publisher to LinkTarget(source.url)), modifier)
}

/** Main's container width for the question count's own column, 42rem. */
private val QUESTIONS_FROM = 672.dp
private const val BAR_SHARE = 0.3f
private val BAR_MIN = 80.dp
private val BAR_MAX = 224.dp
private val QUESTIONS_WIDTH = 104.dp
private val SHARE_WIDTH = 40.dp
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
