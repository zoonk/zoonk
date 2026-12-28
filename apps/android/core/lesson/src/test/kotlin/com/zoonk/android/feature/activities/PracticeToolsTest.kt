package com.zoonk.android.feature.activities

import com.zoonk.android.feature.player.engine.practiceReady
import com.zoonk.android.feature.player.engine.retryAnswer
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.forThisApp
import com.zoonk.api.models.ActivityCheck
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentFormulaModelValue as FormulaModelContent

class PracticeToolsTest {
    @Test
    fun writingRequiresDistinctOriginalAttemptsAndKeepsThemForRevision() {
        val step = ActivityFixtures.step(PracticeFixtures.email, "email").forThisApp()

        fun message(subject: String) = LessonAnswer.Activity(assignmentAnswer(mapOf("subject" to subject, "opening" to "Send it?")))
        for (copy in listOf("Ｎumbers!", "You need a copy by Friday", "send IT", "9A", "a".repeat(241))) {
            assertFalse(step.practiceReady(message(copy)))
        }
        val answer = message("June sales")
        assertTrue(step.practiceReady(answer))
        assertEquals(answer, step.retryAnswer(answer, expected = null))
    }

    /** Core grades every answer the device sends, so a right one the device turned away would never be right for the learner. */
    @Test
    fun theDeviceTellsATryFromARightAnswerAsCoreDoes() {
        val practice = (ActivityFixtures.step(PracticeFixtures.email, "email").content as StepContent.Activity).frame.practice
        for (name in ActivityFixtures.names) {
            val step = ActivityFixtures.step(name)
            val task = step.content as StepContent.Activity
            val tool = step.copy(content = task.copy(frame = task.frame.copy(practice = practice)))
            if (!(tool.content as StepContent.Activity).frame.isHandsOn) continue
            val frame = (tool.content as StepContent.Activity).frame
            val asked = (frame.check as? ActivityCheck.ActivityCheckNumericValue)?.value?.inputs?.associate { it.name to it.value }
            val sliders = (tool.content as StepContent.Activity).content as? FormulaModelContent
            val start =
                sliders
                    ?.value
                    ?.fields
                    ?.variables
                    .orEmpty()
                    .associate { it.name to it.initial }
            val controls = asked?.let { start + it }
            if (frame.usesControls && controls == null) continue
            val given = if (frame.usesControls) controlAnswer(checkNotNull(controls)) else ActivityFixtures.rightAnswer(name)
            val right = LessonAnswer.Activity(checkNotNull(given))
            assertFalse("$name: right answer", tool.isMissedTry(right))
            // A code runner, a query, a pattern, an order, a timeline and a match board send only what's right, so nothing else grades them.
            if (name.substringBefore('.') in SENDS_ONLY_WHAT_IS_RIGHT) continue
            val missed = LessonAnswer.Activity(checkNotNull(ActivityFixtures.missed(name)))
            assertTrue("$name: missed answer", tool.isMissedTry(missed))
        }
    }

    private companion object {
        val SENDS_ONLY_WHAT_IS_RIGHT =
            setOf("codeRunner", "codeTracer", "matchPairs", "patternTester", "processOrder", "sqlPlayground", "timeline")
    }
}
