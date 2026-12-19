package com.zoonk.android.feature.activities

import com.zoonk.android.feature.player.engine.practiceReady
import com.zoonk.android.feature.player.engine.retryAnswer
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.forThisApp
import com.zoonk.api.ApiJson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import com.zoonk.api.models.PlayableLibraryStepActivityContentBoardFields as Fields

class BoardTest {
    private val fields =
        """
        {"capacity":6,"cards":[{"label":"Invitations","work":4},{"label":"Posters","work":6},{"label":"Badges","work":6},
        {"label":"Flyers","work":9},{"label":"Signs","work":8},{"label":"Tickets","work":8}],
        "columns":{"active":"Doing","done":"Done","waiting":"To do"},"days":5,"limits":{"high":6,"low":2}}
        """.trimIndent()

    @Test
    fun aFinishedOrderLeavesItsUnusedShareBehindAndTheNextJobStartsTomorrow() {
        val shop = ApiJson.decodeFromString<Fields>(fields)
        assertEquals(listOf(1.0, 1.0, 0.0, 0.0, 0.0, 0.0), shop.progress(2, 2))
        assertEquals(listOf(1.0, 1.0, 0.5, 1.0 / 3, 0.0, 0.0), shop.progress(3, 2))
        assertEquals(listOf(1.0, 1.0, 1.0, 1.0, 3.0 / 8, 0.0), shop.progress(5, 2))
        assertEquals(listOf(1.0, 312.0 / 360, 312.0 / 360, 312.0 / 540, 0.65, 0.65), shop.progress(5, 6))
    }

    @Test
    fun retryStartsTheOtherRunAndKeepsThePreviousLimitUntilComparison() {
        val step =
            ActivityFixtures
                .step(
                    ApiJson.parseToJsonElement(
                        """
                        {"template":"board","fields":$fields,"prompt":"Run the shop.",
                        "practice":{"bridge":{"title":"Print shop","text":"Compare runs."},"hints":[{"text":"Advance a day."}]},
                        "check":{"kind":"explore","explanation":"The orders share each day."}}
                        """.trimIndent(),
                    ),
                    "shop",
                ).forThisApp()
        val task = step.content as StepContent.Activity
        val finished = LessonAnswer.Activity(controlAnswer(mapOf("day" to 5.0, "limit" to 6.0)))
        assertTrue(step.practiceReady(finished))
        var answer = (step.retryAnswer(finished) as LessonAnswer.Activity).answer
        repeat(5) { day ->
            assertFalse(step.practiceReady(LessonAnswer.Activity(answer)))
            assertEquals(mapOf("day" to day.toDouble(), "limit" to 2.0, "previous" to 6.0), answer.controls)
            answer = requireNotNull(boardRenderer.practice.read(task, answer)?.turn).answer
        }
        assertTrue(step.practiceReady(LessonAnswer.Activity(answer)))
        assertEquals(6.0, answer.controls?.get("previous"))
    }
}
