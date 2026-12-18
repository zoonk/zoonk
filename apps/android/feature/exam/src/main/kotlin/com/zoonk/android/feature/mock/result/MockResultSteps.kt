package com.zoonk.android.feature.mock.result

enum class MockResultPart { Score, Answers, Essays, Speaking, Plan }

/** Where there's room for two panes, the plan sits beside the steps and the answers under the score, so only a phone steps through them. */
data class MockResultStepPart(
    val part: MockResultPart,
    val beside: Boolean,
)

private val BESIDE = setOf(MockResultPart.Answers, MockResultPart.Plan)

fun resultSteps(has: Set<MockResultPart>): List<MockResultStepPart> =
    MockResultPart.entries.filter { it in has }.map { MockResultStepPart(it, it in BESIDE) }
