package com.zoonk.android.feature.stages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.home.LearnRead
import com.zoonk.android.feature.home.LearnStore
import com.zoonk.android.feature.session.PathStop
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.StopPicture
import com.zoonk.android.feature.session.learnKind
import com.zoonk.android.feature.session.stopTitle
import com.zoonk.android.feature.session.toPathStop
import com.zoonk.android.ui.components.DetailRow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.MutedText
import com.zoonk.android.ui.components.QuietDisclosure
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.format.formatProgressShare
import com.zoonk.android.ui.format.rangeText
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.EstimatedScore
import com.zoonk.api.models.GoalPreparation
import com.zoonk.api.models.LearnCover
import com.zoonk.api.models.PathSyllabusSubject
import com.zoonk.api.models.PreparationComponentsMocks
import com.zoonk.api.models.WrittenProjection
import java.util.UUID

/** The number that was tapped, the one thing to do next, and how it's worked out for who asks (main's `NumberDetails`). */
@Composable
fun PreparationDetails(
    standing: Standing,
    /** What Learn leads with; null when nothing can be studied now. */
    next: PathStop?,
    onOpenLearn: () -> Unit,
    /** The exam's, by whose names its written tests go. */
    subjects: List<PathSyllabusSubject> = emptyList(),
    onOpenSubject: (key: String) -> Unit = {},
) {
    val progress =
        when (standing) {
            is Standing.Preparation -> standing.progress
            is Standing.Progress -> standing.progress
            is Standing.Language -> return
        }
    val preparation = progress.preparation ?: return
    val forExam = standing is Standing.Preparation
    val lead = if (forExam) leadScore(preparation, subjects) else null
    val locale = currentLocale()
    when {
        lead != null -> ExamScore(lead, preparation.writtenProjection, subjects, onOpenSubject)
        standing is Standing.Progress -> ShareReadout(standing.share, formatProgressShare(standing.share, locale))
        else -> ShareReadout(preparation.value, formatPercent(preparation.value, locale))
    }
    next?.let { NextStopRow(it, onOpenLearn) }
    QuietDisclosure(stringResource(R.string.plan_how_calculated)) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            PreparationParts(standing, preparation, showsShare = lead != null)
            if (forExam) scoreSource(preparation)?.let { MutedText(it) }
            MutedText(measureNote(preparation, forExam))
        }
    }
}

@Composable
private fun ShareReadout(
    share: Double,
    text: String,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Readout(text, style = MaterialTheme.typography.displayMedium)
        Meter(share.toFloat())
    }
}

/** The one thing to do next, the same one Learn leads with, which it opens. */
@Composable
private fun NextStopRow(
    stop: PathStop,
    onOpen: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        PreparationLabel(stringResource(R.string.plan_up_next), isHeading = true)
        ListRow(
            headline = { Text(stopTitle(stop)) },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            onClick = onOpen,
            leading = { StopPicture(stop.kind.learnKind, stop.picture, NEXT_PICTURE_SIZE, outline = false) },
            leadingIsGlyph = false,
        )
    }
}

private val NEXT_PICTURE_SIZE = 40.dp

/**
 * The stop Learn leads with in [goalId]; null when it leads with something else, such as the exam's day, or with
 * lessons nobody has outlined yet.
 */
@Composable
fun LearnStore.nextStop(goalId: UUID): PathStop? {
    val read by learn.collectShown()
    val day = (read.value as? LearnRead.Day)?.learn ?: return null
    if (day.goal.id != goalId || day.cover != LearnCover.STOP) return null
    return day.next?.toPathStop()?.takeUnless { it.kind == StopKind.Lesson && it.lessonId == null }
}

/** What the exam's likely score is read from, or what it still waits for (main's `useScoreSource`). */
@Composable
private fun scoreSource(preparation: GoalPreparation): String? {
    val mocks = preparation.components.mocks
    val taken = preparation.estimatedScore?.mocks?.toInt()
    val objective = preparation.writtenProjection?.takeIf { it.objective != null }?.objectiveSource
    return when {
        objective == WrittenProjection.ObjectiveSource.SHORT -> {
            if (taken == null) {
                stringResource(R.string.plan_short_mocks)
            } else {
                pluralStringResource(R.plurals.plan_short_mocks_count, taken, taken)
            }
        }

        objective == WrittenProjection.ObjectiveSource.FULL -> {
            stringResource(R.string.plan_full_mocks)
        }

        taken == null -> {
            val waits =
                preparation.estimatesScore != false && mocks.kind == PreparationComponentsMocks.Kind.MOCK_EXAMS && mocks.taken > 0
            if (waits) stringResource(R.string.plan_estimate_waits) else null
        }

        mocks.kind == PreparationComponentsMocks.Kind.FULL_REVIEWS -> {
            pluralStringResource(R.plurals.plan_estimate_based_on_reviews, taken, taken)
        }

        taken == 1 -> {
            stringResource(R.string.plan_estimate_based_on_last)
        }

        else -> {
            pluralStringResource(R.plurals.plan_estimate_based_on, taken, taken)
        }
    }
}

/** Always a range, so it never reads as a promise; whole-number scales as their reports print them. */
@Composable
fun scoreRange(
    start: Double,
    end: Double,
    scale: EstimatedScore.Scale?,
): String {
    val locale = currentLocale()
    // Whole-number scales read as their score reports print them: "1170", never "1,170".
    val grouping = scale == EstimatedScore.Scale.PERCENT || scale == EstimatedScore.Scale.TOEFL
    val low = formatNumber(start, locale, grouping = grouping)
    val high = formatNumber(end, locale, grouping = grouping)
    return when (scale) {
        EstimatedScore.Scale.PERCENT -> {
            rangeText(stringResource(R.string.plan_score_percent, low), stringResource(R.string.plan_score_percent, high))
        }

        EstimatedScore.Scale.TOEFL -> {
            stringResource(R.string.plan_score_band, rangeText(low, high))
        }

        else -> {
            rangeText(low, high)
        }
    }
}

/**
 * What the number is made of. An exam's preparation grows with the topics studied and the answers; a goal's progress
 * lists what shows how well the learner knows its lessons too. A part with nothing to show yet has no row.
 */
@Composable
private fun PreparationParts(
    standing: Standing,
    preparation: GoalPreparation,
    /** The preparation itself, where the sheet leads with the score. */
    showsShare: Boolean,
) {
    val locale = currentLocale()
    val mastery = preparation.components.mastery
    val retention = preparation.components.retention
    val mocks = preparation.components.mocks

    @Composable
    fun count(
        done: Long,
        total: Long,
    ) = stringResource(R.string.plan_done_of_total, formatNumber(done.toDouble(), locale), formatNumber(total.toDouble(), locale))

    val parts =
        buildList {
            // What the total adds up, beside the written tests' own rows.
            if (showsShare && preparation.writtenProjection?.combined != null) {
                objectiveScore(preparation)?.let { add(it.name to scoreText(it)) }
            }
            if (showsShare) add(stringResource(R.string.plan_study_progress) to formatPercent(preparation.value, locale))
            when (standing) {
                is Standing.Preparation -> {
                    standing.topics?.let { topics ->
                        add(stringResource(R.string.plan_topics_studied) to count(topics.studied, topics.total))
                        if (topics.known > 0) add(stringResource(R.string.plan_topics_known) to count(topics.known, topics.total))
                    }
                }

                is Standing.Progress -> {
                    val lessons = standing.lessons
                    add(stringResource(R.string.plan_lessons_studied) to count(lessons.studied, lessons.total))
                    if (lessons.known > 0) add(stringResource(R.string.plan_lessons_known) to count(lessons.known, lessons.total))
                }

                is Standing.Language -> {}
            }
            if (mastery.value != null) add(stringResource(R.string.plan_right_answers) to count(mastery.correct, mastery.answered))
            if (standing is Standing.Progress) {
                retention.value?.let { add(stringResource(R.string.plan_remembered) to formatPercent(it, locale)) }
                if (mocks.taken > 0) testsTaken(mocks)?.let(::add)
            }
        }

    Column {
        parts.forEachIndexed { index, (label, value) -> DetailRow(label, value, mono = true, divided = index > 0) }
    }
}

@Composable
private fun testsTaken(mocks: PreparationComponentsMocks): Pair<String, String>? {
    val taken = formatNumber(mocks.taken.toDouble(), currentLocale())
    return when (mocks.kind) {
        PreparationComponentsMocks.Kind.UNKNOWN_DEFAULT_OPEN_API -> {
            null
        }

        PreparationComponentsMocks.Kind.FULL_REVIEWS -> {
            stringResource(R.string.plan_reviews_of_every_topic) to
                pluralStringResource(R.plurals.plan_reviews_done, mocks.taken.toInt(), mocks.taken.toInt())
        }

        PreparationComponentsMocks.Kind.MOCK_EXAMS -> {
            stringResource(R.string.plan_mock_exams) to taken
        }

        PreparationComponentsMocks.Kind.WEEKLY_CHALLENGES -> {
            stringResource(R.string.plan_weekly_challenges) to taken
        }
    }
}

@Composable
private fun measureNote(
    preparation: GoalPreparation,
    forExam: Boolean,
): String {
    val threshold = formatPercent(TEST_THRESHOLD, currentLocale())
    val mocks = preparation.components.mocks
    return when {
        !forExam -> {
            stringResource(R.string.plan_measure_progress)
        }

        mocks.taken > 0 || mocks.kind == PreparationComponentsMocks.Kind.WEEKLY_CHALLENGES -> {
            stringResource(R.string.plan_measure_exam)
        }

        mocks.kind == PreparationComponentsMocks.Kind.FULL_REVIEWS -> {
            stringResource(R.string.plan_measure_review_once, threshold)
        }

        else -> {
            stringResource(R.string.plan_measure_mock_exam, threshold)
        }
    }
}

/** Core keeps a subject under this share until the learner takes their first test of it. */
private const val TEST_THRESHOLD = 0.75

@Composable
fun PreparationLabel(
    label: String,
    isHeading: Boolean = false,
) {
    Text(
        text = label.uppercase(currentLocale()),
        modifier =
            Modifier.clearAndSetSemantics {
                text = AnnotatedString(label)
                if (isHeading) heading()
            },
        style = MaterialTheme.zoonkType.label,
        color = MaterialTheme.zoonk.faint,
    )
}
