package com.zoonk.android.feature.mock.runner

import kotlin.time.DurationUnit
import kotlin.time.Instant

/** Main's `readMockPace`: [mark] is where an even pace would have the answered bar by now, from 0 to 1. */
data class MockPaceReading(
    val mark: Float,
    val speedUp: Boolean,
)

/** Two questions' time behind says "speed up"; it holds until the learner is within one. */
private const val SPEED_UP_BEHIND = 2.0
private const val BACK_ON_PACE_BEHIND = 1.0

/** Null until two questions' time has passed, and once every question is answered. */
fun readMockPace(
    counts: SectionCounts,
    questionSeconds: Double,
    essaySeconds: Double,
    elapsedSeconds: Double,
    wasSpeedUp: Boolean,
): MockPaceReading? {
    val answeredEssays = counts.essays - counts.blankEssays
    val answeredQuestions = counts.answered - answeredEssays
    if (counts.answered >= counts.total || elapsedSeconds < SPEED_UP_BEHIND * questionSeconds) return null

    val done = answeredQuestions * questionSeconds + answeredEssays * essaySeconds
    val behind = (elapsedSeconds - done) / questionSeconds
    return MockPaceReading(
        mark = ((counts.answered + behind) / counts.total).toFloat().coerceIn(0f, 1f),
        speedUp = behind >= SPEED_UP_BEHIND || (wasSpeedUp && behind > BACK_ON_PACE_BEHIND),
    )
}

/** None in a forward-only section's end review or once the clock ran out. */
fun MockRun.paceAt(
    now: Instant,
    previous: MockPaceReading?,
): MockPaceReading? {
    val current = view.current ?: return null
    val pace = current.pace ?: return null
    if (moves.reviewing || now >= current.deadline) return null
    return readMockPace(
        counts = counts,
        questionSeconds = pace.questionSeconds,
        essaySeconds = pace.essaySeconds,
        elapsedSeconds = (now - pace.startedAt).toDouble(DurationUnit.SECONDS),
        wasSpeedUp = previous?.speedUp == true,
    )
}
