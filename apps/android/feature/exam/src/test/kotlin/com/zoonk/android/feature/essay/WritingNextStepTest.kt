package com.zoonk.android.feature.essay

import com.zoonk.api.models.WritingResultOutputPoints
import org.junit.Assert.assertEquals
import org.junit.Test

/** The one step a result leads with: never "done" for an answer that still has work, as the web's `getNextStep` decides. */
class WritingNextStepTest {
    @Test
    fun aZeroedAnswerIsNeverDone() {
        // An older zeroed answer: no step at all, no kind, yet still the rule it broke, never "nothing left".
        assertEquals(NextStep.Zero(text = "", zeroKind = null), result(ZEROED_RESULT).toGrade()!!.nextStep(ANSWER_TEXT))
        assertEquals(
            NextStep.Zero(text = "", zeroKind = WritingResultOutputPoints.ZeroKind.OFF_TOPIC),
            result(ZEROED_KIND_RESULT).toGrade()!!.nextStep(ANSWER_TEXT),
        )
    }

    @Test
    fun fullMarksPastTheLimitAskToFitIt() = assertEquals(NextStep.Limit, result(LIMIT_RESULT).toGrade()!!.nextStep(ANSWER_TEXT))

    @Test
    fun everyCriterionCompleteIsDone() = assertEquals(NextStep.Done, result(DONE_RESULT).toGrade()!!.nextStep(ANSWER_TEXT))
}
