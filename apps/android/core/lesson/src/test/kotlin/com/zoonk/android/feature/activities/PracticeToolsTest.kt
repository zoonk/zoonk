package com.zoonk.android.feature.activities

import com.zoonk.android.feature.player.engine.practiceReady
import com.zoonk.android.feature.player.engine.retryAnswer
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.steps.forThisApp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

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
}
