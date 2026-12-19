package com.zoonk.android.feature.activities

import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.activities.code.pattern
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.api.encodeWithKnownEnums
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ActivityFixturesTest {
    @Test
    fun tryingAgainAcceptsTheSameAnswersAsTheOriginalActivity() {
        for (name in ActivityFixtures.names) {
            val task = ActivityFixtures.step(name).content as StepContent.Activity
            val expected = ActivityFixtures.expected(name)
            val right = requireNotNull(ActivityFixtures.rightAnswer(name))
            val miss = requireNotNull(ActivityFixtures.missed(name))
            assertTrue("$name: right", task.replay(right, expected, right.pattern).isCorrect)
            assertTrue("$name: miss", !task.replay(miss, expected, right.pattern).isCorrect)
        }
    }

    @Test
    fun everyBundledActivityAndAnswerCanBePlayed() {
        for (name in ActivityFixtures.names) {
            val step = ActivityFixtures.step(name)
            assertEquals(name, step.id)
            assertTrue(name, step.content is StepContent.Activity)
            val right = requireNotNull(ActivityFixtures.rightAnswer(name)) { "$name: missing correct answer" }
            val missed = requireNotNull(ActivityFixtures.missed(name)) { "$name: missing incorrect answer" }
            assertNotNull("$name: correct answer", encodeWithKnownEnums(ActivityAnswer.serializer(), right))
            assertNotNull("$name: incorrect answer", encodeWithKnownEnums(ActivityAnswer.serializer(), missed))
        }
        val activityKinds = ActivityFixtures.names.mapTo(mutableSetOf()) { it.substringBefore('.') }
        assertEquals(34, activityKinds.size)

        for (name in ActivityFixtures.exploreNames) {
            val explanation = ActivityFixtures.exploreStep(name).content as? StepContent.Explanation
            assertNotNull("$name: explored activity", explanation?.explore)
        }
    }
}
