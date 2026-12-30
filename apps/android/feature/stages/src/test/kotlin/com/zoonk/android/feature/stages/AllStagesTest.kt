package com.zoonk.android.feature.stages

import com.zoonk.api.models.GoalStageRow
import com.zoonk.api.models.StageCloser
import com.zoonk.api.models.StageState
import org.junit.Assert.assertEquals
import org.junit.Test

class AllStagesTest {
    /** Fails: a learner on a long plan loses the stages that come next, or meets hundreds of them. */
    @Test
    fun theStagesFarPastTheLearnersFoldAndTheNextOnesStay() {
        assertEquals(48, farStagesFrom(plan(300), opening = 39))
        assertEquals(12, farStagesFrom(plan(12), opening = 0))
        assertEquals(300, farStagesFrom(plan(300), opening = 289))
        assertEquals(300, farStagesFrom(plan(300), opening = 300))
    }

    /** A plan with a Trickster closing every third stage. */
    private fun plan(count: Int) =
        (1..count).map { number ->
            GoalStageRow(
                lessonsDone = 0,
                lessonsTotal = 5,
                picture = null,
                subject = null,
                title = "Stage $number",
                closer =
                    StageCloser(
                        StageCloser.Kind.TRICKSTER,
                        null,
                        StageCloser.State.TODO,
                        "trickster:$number",
                    ).takeIf { number % 3 == 0 },
                id = number.toLong(),
                lastNumber = number.toLong(),
                number = number.toLong(),
                state = StageState.TODO,
            )
        }
}
