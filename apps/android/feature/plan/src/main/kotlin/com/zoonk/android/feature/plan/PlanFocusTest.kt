package com.zoonk.android.feature.plan

import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatMomentDay
import com.zoonk.api.models.FocusTestOffer
import com.zoonk.api.models.FocusTestSummary
import com.zoonk.api.models.LanguageLevelTestResultResultRangesValue
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanPlacementTest
import com.zoonk.api.models.PlanPlacementTestLanguage
import com.zoonk.api.models.PlanPlacementTestLearn

/** The test's first sitting, for a learner who hasn't started it and whose time doesn't cover everything: where a focus would help most. */
fun focusTestOffer(plan: Plan): FocusTestOffer? =
    plan.focusTest
        ?.takeIf { it.state == FocusTestSummary.State.NOT_STARTED && planCoverage(plan) != null }
        ?.offer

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

/** The Focus test's place on the plan: its name and one line; what it can do is on the screen it opens. */
@Composable
internal fun PlanFocusTestRow(
    summary: FocusTestSummary,
    onOpen: () -> Unit,
) {
    ListRow(
        headline = { Text(stringResource(R.string.focustest_title)) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        onClick = onOpen,
        supporting = { Text(focusTestLine(summary)) },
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

@Composable
private fun about(minutes: Long): String = stringResource(R.string.placementtest_about, formatMinutes(minutes.toInt(), currentLocale()))

@Composable
private fun done(
    finishedAt: kotlin.time.Instant,
    lessonsSkipped: Long,
): String = factsLine(lessonsSkippedLine(lessonsSkipped.toInt()), formatMomentDay(finishedAt, currentLocale()))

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

/** The test's one line on the plan: what it's for and what it costs, where the learner is, or its last result and when. */
@Composable
private fun placementTestLine(test: PlanPlacementTest): String =
    when (test) {
        is PlanPlacementTest.PlanPlacementTestUnknownValue -> {
            ""
        }

        is PlanPlacementTest.PlanPlacementTestLanguageValue -> {
            val row = test.value
            val result = row.result
            when {
                row.state == PlanPlacementTestLanguage.State.CONTINUE -> {
                    factsLine(
                        stringResource(R.string.placementtest_in_progress),
                        row.total?.let { questionOf(row.answered ?: 0, it) },
                    )
                }

                result != null -> {
                    done(result.finishedAt, result.lessonsSkipped)
                }

                else -> {
                    factsLine(stringResource(R.string.placementtest_find_level), about(row.estimatedMinutes))
                }
            }
        }

        is PlanPlacementTest.PlanPlacementTestLearnValue -> {
            val row = test.value
            val attempt = row.attempt
            val result = row.result
            when {
                attempt != null -> {
                    factsLine(stringResource(R.string.placementtest_in_progress), questionOf(attempt.answered, attempt.questions))
                }

                result != null -> {
                    done(result.finishedAt, result.lessonsSkipped)
                }

                else -> {
                    factsLine(stringResource(R.string.placementtest_skip_lessons), row.offer?.estimatedMinutes?.let { about(it) })
                }
            }
        }
    }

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

/** Main's `PlanPlacementTest`: the plan's way into the test of what the learner already knows, the same piece as the Focus test's. */
@Composable
internal fun PlanPlacementTestRow(
    test: PlanPlacementTest,
    onOpen: () -> Unit,
) {
    ListRow(
        headline = { Text(stringResource(if (test.isLanguage) R.string.placementtest_level_title else R.string.placementtest_title)) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        onClick = onOpen,
        supporting = { Text(placementTestLine(test)) },
    )
}

private const val READING = "reading"
private const val LISTENING = "listening"
