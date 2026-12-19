package com.zoonk.android.feature.activities

import com.zoonk.android.feature.player.engine.practiceReady
import com.zoonk.android.feature.player.engine.retryAnswer
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.steps.forThisApp
import com.zoonk.api.ApiJson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PracticeToolsTest {
    @Test
    fun markingNeedsExactlyTheRequestedNumberOfDifferentPassagesEvenForAMiss() {
        val step = ActivityFixtures.step("markText").forThisApp()

        fun ready(vararg ids: String) = step.practiceReady(LessonAnswer.Activity(selectionAnswer(ids.toList())))
        assertFalse(ready("a"))
        assertFalse(ready("a", "a"))
        assertFalse(ready("a", "unknown"))
        assertFalse(ready("a", "b", "c"))
        assertTrue(ready("a", "b"))
        assertTrue(ready("a", "c"))
    }

    @Test
    fun writingRequiresDistinctOriginalAttemptsAndKeepsThemForRevision() {
        val step =
            ActivityFixtures
                .step(
                    ApiJson.parseToJsonElement(
                        """
                        {
                          "template":"shortWriting","prompt":"Rewrite the two lines.",
                          "fields":{
                            "situation":"Bea has the sales report for June. You need a copy by Friday.",
                            "parts":[
                              {"id":"subject","label":"Subject","original":"Numbers","sample":"June sales report"},
                              {"id":"opening","label":"First sentence","sample":"Bea, could you send me the report?"}
                            ],
                            "criteria":[
                              {"observed":"You address Bea.","suggestion":"Name Bea."},
                              {"observed":"You name the report.","suggestion":"Name the report."}
                            ],
                            "stretch":"Try putting the deadline in the subject too."
                          },
                          "practice":{"bridge":{"title":"Email","text":"Write to Bea."},"hints":[{"text":"Type."},{"text":"Ask."}]},
                          "check":{"kind":"explore","explanation":"A direct question tells Bea how to help."}
                        }
                        """.trimIndent(),
                    ),
                    "email",
                ).forThisApp()

        fun message(subject: String) = LessonAnswer.Activity(assignmentAnswer(mapOf("subject" to subject, "opening" to "Send it?")))
        for (copy in listOf("Ｎumbers!", "You need a copy by Friday", "send IT", "9A", "a".repeat(241))) {
            assertFalse(step.practiceReady(message(copy)))
        }
        val answer = message("June sales")
        assertTrue(step.practiceReady(answer))
        assertEquals(answer, step.retryAnswer(answer))
    }
}
