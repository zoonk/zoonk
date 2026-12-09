package com.zoonk.android.feature.mock.runner

import kotlin.time.DurationUnit
import kotlin.time.Instant

/** Main's `readMockPace`: [mark] is where an even pace would have the answered bar by now, from 0 to 1. */
data class MockPaceReading(
    val mark: Float,
    val speedUp: Boolean,
)

/**
 * "Speed up" comes two questions' time behind and holds until the learner is within one, but never lets them fall
 * behind by more than a share of the time left, so the last minutes still warn.
 */
private class PaceRule(
    val questions: Double,
    val shareOfLeft: Double,
)

private val SPEED_UP = PaceRule(questions = 2.0, shareOfLeft = 0.1)
private val BACK_ON_PACE = PaceRule(questions = 1.0, shareOfLeft = 0.05)

/**
 * Null until two questions' time has passed, and once every question is answered. [answered] and [total] count as
 * the answered bar does; an essay is credited by the time spent on it, up to its share of the clock.
 */
fun readMockPace(
    answered: Int,
    answeredQuestions: Int,
    total: Int,
    essaySecondsSpent: List<Double>,
    questionSeconds: Double,
    essaySeconds: Double,
    elapsedSeconds: Double,
    leftSeconds: Double,
    wasSpeedUp: Boolean,
): MockPaceReading? {
    if (answered >= total || elapsedSeconds < SPEED_UP.questions * questionSeconds) return null

    val essays = essaySecondsSpent.sumOf { it.coerceAtMost(essaySeconds) }
    val behind = elapsedSeconds - answeredQuestions * questionSeconds - essays

    fun allowance(rule: PaceRule) = minOf(rule.questions * questionSeconds, rule.shareOfLeft * leftSeconds)

    return MockPaceReading(
        mark = ((answered + behind / questionSeconds) / total).toFloat().coerceIn(0f, 1f),
        speedUp = behind >= allowance(SPEED_UP) || (wasSpeedUp && behind > allowance(BACK_ON_PACE)),
    )
}

/** None in a forward-only section's end review or once the clock ran out. */
fun MockRun.paceAt(
    now: Instant,
    previous: MockPaceReading?,
    timeOnQuestionMs: (String) -> Long,
): MockPaceReading? {
    val current = view.current ?: return null
    val pace = current.pace ?: return null
    if (moves.reviewing || now >= current.deadline) return null
    val counts = counts
    return readMockPace(
        answered = counts.answered,
        answeredQuestions = counts.answered - (counts.essays - counts.blankEssays),
        total = counts.total,
        essaySecondsSpent = questions.filter { it.essay }.map { timeOnQuestionMs(it.itemId) / MS_PER_SECOND },
        questionSeconds = pace.questionSeconds,
        essaySeconds = pace.essaySeconds,
        elapsedSeconds = (now - pace.startedAt).toDouble(DurationUnit.SECONDS),
        leftSeconds = (current.deadline - now).toDouble(DurationUnit.SECONDS),
        wasSpeedUp = previous?.speedUp == true,
    )
}

private const val MS_PER_SECOND = 1000.0
