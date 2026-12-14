package com.zoonk.android.feature.plan

import androidx.annotation.DrawableRes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.languageName
import com.zoonk.api.models.FocusTestOffer
import com.zoonk.api.models.FocusTestSummary
import com.zoonk.api.models.LanguageLevelTestResultResultRangesValue
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanPlacementTest
import com.zoonk.api.models.PlanPlacementTestLanguage
import com.zoonk.api.models.PlanPlacementTestLearn

/** The test's first sitting, for a learner who hasn't started it: where a focus would help most. */
fun focusTestOffer(plan: Plan): FocusTestOffer? = plan.focusTest?.takeIf { it.state == FocusTestSummary.State.NOT_STARTED }?.offer

/** The test's one line on the plan: what it's for and what it costs, where the learner is, or where its result is. */
@Composable
internal fun focusTestLine(summary: FocusTestSummary): String {
    val minutes = summary.offer?.minutes?.let { stringResource(R.string.placementtest_about, formatMinutes(it.toInt(), currentLocale())) }
    return when (summary.state) {
        FocusTestSummary.State.UNKNOWN_DEFAULT_OPEN_API -> {
            ""
        }

        FocusTestSummary.State.NOT_STARTED -> {
            factsLine(
                stringResource(if (summary.suggestsFocus) R.string.focustest_find_focus else R.string.focustest_find_start),
                minutes,
            )
        }

        FocusTestSummary.State.SITTING -> {
            factsLine(stringResource(R.string.focustest_in_progress), summary.sitting?.let { questionOf(it.answered, it.questions) })
        }

        FocusTestSummary.State.CHECKED -> {
            stringResource(R.string.focustest_see_your_result)
        }
    }
}

@Composable
internal fun PlanFocusTestRow(
    summary: FocusTestSummary,
    onOpen: () -> Unit,
) {
    val end =
        when (summary.state) {
            FocusTestSummary.State.SITTING -> summary.sitting?.let { questionOf(it.answered, it.questions) }
            FocusTestSummary.State.CHECKED -> stringResource(R.string.plan_test_result)
            else -> null
        }
    val invitation =
        if (summary.state == FocusTestSummary.State.NOT_STARTED) {
            stringResource(if (summary.suggestsFocus) R.string.focustest_find_focus else R.string.focustest_find_start)
        } else {
            null
        }
    TestRow(R.drawable.ic_my_location, stringResource(R.string.focustest_title), end, onOpen, invitation)
}

@Composable
private fun TestRow(
    @DrawableRes icon: Int,
    title: String,
    end: String?,
    onOpen: () -> Unit,
    invitation: String?,
) {
    ListRow(
        headline = { Text(title) },
        supporting = invitation?.let { { Text(it) } },
        onClick = onOpen,
        leading = { MarkIcon(icon) },
        meta = end?.let { { Text(it, style = MaterialTheme.typography.bodyMedium) } },
    )
}

/** "B1–B2": the levels a skill's answers place it between, never one level it can't promise. */
@Composable
fun levelRange(range: LanguageLevelTestResultResultRangesValue): String =
    if (range.low.value ==
        range.high.value
    ) {
        range.low.value
    } else {
        stringResource(R.string.placementtest_level_range, range.low.value, range.high.value)
    }

/** A language test's ranges, reading then listening, each named by its skill. */
@Composable
fun levelRangeFacts(ranges: Map<String, LanguageLevelTestResultResultRangesValue>): List<String> =
    listOfNotNull(
        ranges[READING]?.let { stringResource(R.string.placementtest_reading_range, levelRange(it)) },
        ranges[LISTENING]?.let { stringResource(R.string.placementtest_listening_range, levelRange(it)) },
    )

@Composable
fun lessonsSkippedLine(lessons: Int): String =
    if (lessons == 0) {
        stringResource(R.string.placementtest_no_lessons_skipped)
    } else {
        pluralStringResource(R.plurals.placementtest_lessons_skipped, lessons, lessons)
    }

/** The question an open test asks next, by number; null once its answers reach its ceiling, which closing ends. */
internal fun nextQuestion(
    answered: Long,
    total: Long,
): Long? = (answered + 1).takeIf { answered < total }

/** "Question 3 of 8" while there's one left to ask; an open test with none left says only that it's in progress. */
@Composable
private fun questionOf(
    answered: Long,
    total: Long,
): String? = nextQuestion(answered, total)?.let { stringResource(R.string.onboarding_test_question_progress, it.toInt(), total.toInt()) }

val PlanPlacementTest.isLanguage: Boolean get() = this is PlanPlacementTest.PlanPlacementTestLanguageValue

/** A language course's test is its level test. */
val PlanPlacementTest.opensLevelTest: Boolean
    get() = this is PlanPlacementTest.PlanPlacementTestLanguageValue

/** A test there's nothing left to check with has no row, as main hides it. */
fun PlanPlacementTest.isShown(): Boolean =
    when (this) {
        is PlanPlacementTest.PlanPlacementTestUnknownValue -> {
            false
        }

        is PlanPlacementTest.PlanPlacementTestLearnValue -> {
            value.state != PlanPlacementTestLearn.State.START || value.estimatedMinutes > 0
        }

        is PlanPlacementTest.PlanPlacementTestLanguageValue -> {
            value.state != PlanPlacementTestLanguage.State.START ||
                value.estimatedMinutes > 0
        }
    }

/** "Level" alone is the game's level, so the test says whose level it finds. */
@Composable
fun levelTestName(language: String?): String =
    if (language.isNullOrEmpty()) {
        stringResource(R.string.placementtest_any_language_level_title)
    } else {
        stringResource(R.string.placementtest_language_level_title, languageName(language, currentLocale()))
    }

@Composable
internal fun PlanPlacementTestRow(
    test: PlanPlacementTest,
    language: String?,
    onOpen: () -> Unit,
) {
    val result = stringResource(R.string.plan_test_result)
    val end =
        when (test) {
            is PlanPlacementTest.PlanPlacementTestUnknownValue -> {
                null
            }

            is PlanPlacementTest.PlanPlacementTestLanguageValue -> {
                val row = test.value
                when {
                    row.state == PlanPlacementTestLanguage.State.CONTINUE -> row.total?.let { questionOf(row.answered ?: 0, it) }
                    row.result != null -> result
                    else -> null
                }
            }

            is PlanPlacementTest.PlanPlacementTestLearnValue -> {
                val row = test.value
                row.attempt?.let { questionOf(it.answered, it.questions) } ?: result.takeIf { row.result != null }
            }
        }
    val offer = !test.isLanguage && end == null
    TestRow(
        R.drawable.ic_fast_forward,
        when {
            test.isLanguage -> levelTestName(language)
            offer -> stringResource(R.string.placementtest_start_title)
            else -> stringResource(R.string.placementtest_title)
        },
        if (offer) stringResource(R.string.placementtest_test) else end,
        onOpen,
        null,
    )
}

private const val READING = "reading"
private const val LISTENING = "listening"
