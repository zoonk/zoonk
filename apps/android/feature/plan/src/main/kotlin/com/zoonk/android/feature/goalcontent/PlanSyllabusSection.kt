package com.zoonk.android.feature.goalcontent

import android.icu.text.ListFormatter
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.plan.LeftOutTopicsLine
import com.zoonk.android.feature.plan.optionalStudyLabel
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.QuietDisclosure
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SectionLabel
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatProgressShare
import com.zoonk.android.ui.theme.layoutEnd
import com.zoonk.api.models.Syllabus
import com.zoonk.api.models.SyllabusCourseWeights
import com.zoonk.api.models.SyllabusSubject

/**
 * The Plan's structure (main's `SyllabusSection`): an exam's subjects or the plan's modules, grouped
 * as the notice groups them, each with its progress and opening its page through [onOpenSubject]
 * with the subject's key. Show it only when [hasSubjectPages]. Its words start a row's inset in, so a column
 * bleeds it by `LIST_ITEM_INSET`: only a highlighted row's fill reaches past the column's edge.
 */
@Composable
fun PlanSyllabusSection(
    syllabus: Syllabus,
    onOpenSubject: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val groups = groupSubjects(syllabus.subjects, modules = syllabus.kind == Syllabus.Kind.MODULES)
    val exam = syllabus.isExam
    val extraLabel = optionalStudyLabel(syllabus.hasNotice == true, syllabus.examDocument)

    BoxWithConstraints(modifier.fillMaxWidth()) {
        val questions = maxWidth >= QUESTIONS_FROM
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
                        questions = questions,
                        barWidth = barWidth,
                        module = !exam,
                        onClick = { onOpenSubject(subject.key) },
                    )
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
    subject: SyllabusSubject,
    alsoIn: String?,
    questions: Boolean,
    barWidth: Dp,
    module: Boolean,
    onClick: () -> Unit,
) {
    val notPlanned = subject.notPlannedReason != null
    // Optional study's count says its progress where a bar goes; a share or a bar would sit under Preparation, which the exam doesn't measure for it.
    val bar = if (notPlanned || subject.isExtra) null else subject.bar
    val share = bar?.share ?: subject.preparation
    val locale = currentLocale()
    val progressText = if (subject.isExtra) "" else share?.let { formatProgressShare(it, locale) }.orEmpty()
    val questionCount = subject.questions?.takeIf { it > 0 }?.toInt()

    val name: @Composable (Modifier) -> Unit = { nameModifier ->
        Column(nameModifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = subject.shortName,
                color = if (notPlanned) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
            )
            if (alsoIn != null) {
                Text(alsoIn, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }
            LeftOutTopicsLine(subject.leftOut.size)
        }
    }
    val progress: @Composable (Modifier) -> Unit = { progressModifier ->
        when {
            bar != null -> {
                CoverageBar(studied = bar.studied, known = bar.known, modifier = progressModifier)
            }

            notPlanned -> {
                val reason = planOutsideReason(subject.notPlannedReason, module)
                DashedTrack(progressModifier.semantics { contentDescription = reason })
            }

            else -> {
                Text(
                    lessonsDoneText(subject),
                    progressModifier,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
    }

    // Main's one line a subject: its name, then its bar, so the bars sort the subjects by eye.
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
                progress(Modifier.width(barWidth))
            }
        },
        onClick = onClick,
        meta = {
            Text(
                text = progressText,
                modifier = Modifier.widthIn(min = SHARE_WIDTH),
                color = if (notPlanned) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                style = factsStyle(),
                textAlign = layoutEnd(),
            )
        },
    )
}

/** Main's track for a subject the plan leaves out: empty and dashed, as the phases the time can't reach are. */
@Composable
private fun DashedTrack(modifier: Modifier) {
    val ink = MaterialTheme.colorScheme.onSurface.copy(alpha = DASHED_ALPHA)
    Canvas(modifier.height(TRACK_HEIGHT)) {
        val stroke = 1.dp.toPx()
        drawRoundRect(
            ink,
            topLeft = Offset(stroke / 2, stroke / 2),
            size = Size(size.width - stroke, size.height - stroke),
            cornerRadius = CornerRadius(size.height / 2),
            style = Stroke(stroke, pathEffect = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 3.dp.toPx()))),
        )
    }
}

private const val DASHED_ALPHA = 0.35f
private val TRACK_HEIGHT = 6.dp

/** Optional study isn't on the exam, so its row counts the lessons done instead of a readiness share. */
@Composable
private fun lessonsDoneText(subject: SyllabusSubject): String {
    val total = subject.lessonsTotal.toInt()
    return pluralStringResource(R.plurals.plan_lessons_of, total, subject.lessonsDone.toInt(), total)
}

@Composable
private fun QuestionsSourceNote(
    syllabus: Syllabus,
    modifier: Modifier = Modifier,
) {
    val source = syllabus.questionsSource ?: return
    val publisher = sourceHost(source.url)
    val edition = source.edition
    val sentence =
        if (edition != null) {
            stringResource(R.string.goalcontent_questions_source_edition, edition, publisher)
        } else {
            stringResource(R.string.goalcontent_questions_source_latest, publisher)
        }

    SectionNote(annotate(sentence, publisher to LinkTarget(source.url)), modifier)
}

/** How the learner's course weighs the exam's parts, which the plan's time follows. */
@Composable
private fun CourseWeightsNote(
    subjects: List<SyllabusSubject>,
    weights: SyllabusCourseWeights?,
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
            "missing" -> R.string.today_coming_not_written
            "time" -> R.string.plan_outside_others_first
            else -> R.string.plan_not_in_your_plan
        },
    )
