package com.zoonk.android.feature.activities

import androidx.test.ext.junit.runners.AndroidJUnit4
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
    fun onlyTheCheckGivesTheSortAndTableSolutions() {
        val fields = ActivityFixtures.fields("categorize")
        assertTrue("Ash and gas form." !in fields.toString())
        assertEquals("chemical", ActivityFixtures.expected("categorize").assignmentPairs?.get("i1"))
        assertEquals("Ash and gas form.", ActivityFixtures.expected("categorize").assignmentReasons?.get("i1"))
        assertTrue("sum" !in ActivityFixtures.fields("fillTable.budget").toString())
        assertEquals("90000", ActivityFixtures.expected("fillTable.budget").assignmentPairs?.get("r3c1"))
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
        assertEquals(37, activityKinds.size)

        for (name in ActivityFixtures.exploreNames) {
            val explanation = ActivityFixtures.exploreStep(name).content as? StepContent.Explanation
            assertNotNull("$name: explored activity", explanation?.explore)
        }
    }
}
