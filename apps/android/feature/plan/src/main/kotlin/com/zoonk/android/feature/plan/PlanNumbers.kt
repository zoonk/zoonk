package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.goalcontent.WriteNow
import com.zoonk.android.feature.language.CanDoList
import com.zoonk.android.feature.language.SkillLevelsCard
import com.zoonk.android.feature.speaking.SpeakingMockCard
import com.zoonk.android.feature.speaking.SpeakingPracticeRow
import com.zoonk.android.ui.components.DetailRow
import com.zoonk.android.ui.components.KindDot
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.MeterTick
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.QuietDisclosure
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.format.formatProgressShare
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.EstimatedScore
import com.zoonk.api.models.GoalPreparation
import com.zoonk.api.models.GoalProgressStillNeeded
import com.zoonk.api.models.LanguageLevelTestResultResultRangesValue
import com.zoonk.api.models.PreparationComponentsMocks

@Composable
internal fun standingTitle(standing: Standing) =
    when (standing) {
        is Standing.Preparation -> {
            stringResource(R.string.plan_your_preparation)
        }

        is Standing.Progress, is Standing.Language -> {
            stringResource(R.string.plan_your_progress)
        }
    }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun DetailsSheet(
    title: String,
    onDismiss: () -> Unit,
    content: @Composable ColumnScope.() -> Unit,
) {
    ModalBottomSheet(onDismissRequest = onDismiss) {
        DetailsSheetBody(
            title,
            Modifier.verticalScroll(rememberScrollState()).padding(start = SHEET_MARGIN, end = SHEET_MARGIN, bottom = 32.dp),
            content,
        )
    }
}

/** A number's details sheet below its handle: its title over its content. */
@Composable
internal fun DetailsSheetBody(
    title: String,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(28.dp)) {
        Text(title, modifier = Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
        content()
    }
}

@Composable
internal fun LanguageDetails(
    standing: Standing.Language,
    links: PlanLinks,
    ranges: Map<String, LanguageLevelTestResultResultRangesValue> = emptyMap(),
) {
    val language = standing.progress
    SectionHeader(
        stringResource(R.string.language_lesson_level),
        detail =
            language.level?.label ?: stringResource(R.string.stats_not_yet),
    )
    SkillLevelsCard(language, ranges)
    CanDoList(language.canDo)
    if (language.speaking != null) SpeakingPracticeRow(onOpen = links::speaking, modifier = Modifier.bleed(LIST_ITEM_INSET))
    language.speakingMock?.let { exam ->
        SpeakingMockCard(exam, language.goal.id, language.speakingMockPaused, open = links::open)
    }
}

/** The number that was tapped and what it's made of (main's `PreparationDetails`). */
@Composable
internal fun PreparationDetails(
    standing: Standing,
    links: PlanLinks,
) {
    val progress =
        when (standing) {
            is Standing.Preparation -> standing.progress
            is Standing.Progress -> standing.progress
            is Standing.Language -> return
        }
    val preparation = progress.preparation ?: return
    val forExam = standing is Standing.Preparation
    val locale = currentLocale()
    val share = if (standing is Standing.Progress) standing.share else preparation.value
    val projection = preparation.writtenProjection
    val scoreFirst =
        forExam &&
            (preparation.estimatedScore != null || projection?.objective != null || projection?.parts?.any { it.range != null } == true)
    if (scoreFirst) EstimatedScoreBlock(preparation, links.writeNow)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (forExam) PreparationLabel(stringResource(R.string.plan_study_progress))
        Readout(
            if (forExam) formatPercent(share, locale) else formatProgressShare(share, locale),
            style = if (scoreFirst) MaterialTheme.typography.titleLarge else MaterialTheme.typography.displayMedium,
        )
        val mocks = preparation.components.mocks
        Box {
            Meter(share.toFloat())
            if (forExam && mocks.kind != PreparationComponentsMocks.Kind.WEEKLY_CHALLENGES && mocks.taken == 0L) {
                MeterTick(TEST_THRESHOLD.toFloat(), Modifier.matchParentSize())
            }
        }
    }
    if (forExam && !scoreFirst) EstimatedScoreBlock(preparation, links.writeNow)
    PreparationParts(standing, preparation)
    NextSteps(preparation, progress.stillNeeded, links)
    QuietDisclosure(stringResource(R.string.plan_how_calculated)) {
        MetaLine(measureNote(preparation, forExam))
    }
}

@Composable
private fun EstimatedScoreBlock(
    preparation: GoalPreparation,
    writeNow: WriteNow?,
) {
    val score = preparation.estimatedScore
    val mocks = preparation.components.mocks
    preparation.writtenProjection?.let { projection ->
        WrittenProjectionScore(
            projection,
            preparation.estimatesScore != false,
            score?.mocks?.toInt(),
            score?.let { estimateSource(it, mocks) },
            writeNow,
        )
        return
    }
    if (score == null) {
        val waits = preparation.estimatesScore != false && mocks.kind == PreparationComponentsMocks.Kind.MOCK_EXAMS
        if (waits && mocks.taken > 0) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                KindDot(LearnKind.Mock)
                MetaLine(stringResource(R.string.plan_estimate_waits))
            }
        }
        return
    }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        PreparationLabel(stringResource(R.string.plan_estimated_score))
        Readout(scoreRange(score.low, score.high, score.scale))
        MetaLine(estimateSource(score, mocks))
    }
}

@Composable
private fun estimateSource(
    score: EstimatedScore,
    mocks: PreparationComponentsMocks,
): String {
    val taken = score.mocks.toInt()
    return when {
        mocks.kind == PreparationComponentsMocks.Kind.FULL_REVIEWS -> {
            pluralStringResource(
                R.plurals.plan_estimate_based_on_reviews,
                taken,
                taken,
            )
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
internal fun scoreRange(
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
            joined(stringResource(R.string.plan_score_percent, low), stringResource(R.string.plan_score_percent, high))
        }

        EstimatedScore.Scale.TOEFL -> {
            stringResource(R.string.plan_score_band, joined(low, high))
        }

        else -> {
            joined(low, high)
        }
    }
}

@Composable
private fun joined(
    low: String,
    high: String,
): String = if (low == high) low else stringResource(R.string.plan_score_range, low, high)

/** A part with nothing to show yet has no row. */
@Composable
private fun PreparationParts(
    standing: Standing,
    preparation: GoalPreparation,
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
            retention.value?.let { add(stringResource(R.string.plan_remembered) to formatPercent(it, locale)) }
            if (mocks.taken > 0) testsTaken(mocks)?.let(::add)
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
    return when {
        !forExam -> {
            stringResource(R.string.plan_measure_progress)
        }

        preparation.components.mocks.kind == PreparationComponentsMocks.Kind.FULL_REVIEWS -> {
            stringResource(R.string.plan_measure_review_once, threshold)
        }

        else -> {
            stringResource(R.string.plan_measure_mock_exam, threshold)
        }
    }
}

private data class NextStep(
    val label: String,
    val count: Int? = null,
    val opensExam: Boolean = false,
)

/** At most two steps, the test's last: a learner without mock exams reviews every topic, as their day names it. */
@Composable
private fun NextSteps(
    preparation: GoalPreparation,
    stillNeeded: GoalProgressStillNeeded,
    links: PlanLinks,
) {
    val locale = currentLocale()
    val mocks = preparation.components.mocks
    val fading = preparation.skills.fading.toInt()
    val skills =
        NextStep(
            stringResource(
                if (stillNeeded.rule == GoalProgressStillNeeded.Rule.EXAM_WEIGHTED) {
                    R.string.plan_next_topics_count_most
                } else {
                    R.string.plan_next_keep_going
                },
            ),
        ).takeIf { stillNeeded.left > 0 }
    val memory =
        NextStep(
            stringResource(R.string.plan_next_review_forgetting),
            count = fading,
        ).takeIf { fading > 0 }
    val test =
        when (mocks.kind) {
            PreparationComponentsMocks.Kind.UNKNOWN_DEFAULT_OPEN_API -> {
                null
            }

            PreparationComponentsMocks.Kind.FULL_REVIEWS -> {
                NextStep(stringResource(R.string.plan_next_review_every_topic))
            }

            PreparationComponentsMocks.Kind.MOCK_EXAMS -> {
                NextStep(stringResource(R.string.plan_still_first_mock), opensExam = true)
            }

            PreparationComponentsMocks.Kind.WEEKLY_CHALLENGES -> {
                NextStep(stringResource(R.string.plan_still_trickster))
            }
        }.takeIf { mocks.taken == 0L }
    val steps = listOfNotNull(skills, memory, test).take(MAX_STEPS_SHOWN)
    if (steps.isEmpty()) return

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        PreparationLabel(stringResource(R.string.plan_next), isHeading = true)
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            steps.forEach { step ->
                val opensExam = step.opensExam && links.hasExam
                ListRow(
                    headline = { Text(step.label) },
                    onClick = if (opensExam) links::exam else null,
                    leading = if (opensExam) ({ KindMark(LearnKind.Mock) }) else null,
                    meta =
                        step.count?.let { count ->
                            { Text(formatNumber(count.toDouble(), locale), color = MaterialTheme.colorScheme.onSurface) }
                        },
                )
            }
        }
    }
}

private const val MAX_STEPS_SHOWN = 2

/** Core keeps a subject under this share until the learner takes their first test of it. */
private const val TEST_THRESHOLD = 0.75

@Composable
internal fun PreparationLabel(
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
